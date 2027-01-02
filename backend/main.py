from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from typing import Dict, List, Optional, Tuple, Union
import base64
import hashlib
import hmac
import json
import os
import re
import time
import threading
from uuid import UUID
from dotenv import load_dotenv
import cloudinary
import cloudinary.api
import cloudinary.uploader
from database import get_supabase, supabase as supabase_client

# Load .env if it exists (for local dev), but prioritize system env vars (for production)
env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")
if os.path.exists(env_path):
    load_dotenv(env_path)

CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME")
API_KEY = os.getenv("CLOUDINARY_API_KEY")
API_SECRET = os.getenv("CLOUDINARY_API_SECRET")

CLOUDINARY_CONFIGURED = all([CLOUD_NAME, API_KEY, API_SECRET])

# Cloudinary configuration
if CLOUDINARY_CONFIGURED:
    cloudinary.config(
        cloud_name=CLOUD_NAME,
        api_key=API_KEY,
        api_secret=API_SECRET,
        secure=True,
    )
    print(f"Cloudinary connected successfully for: {CLOUD_NAME}")
else:
    print("WARNING: Cloudinary credentials missing! API will return mock data.")

app = FastAPI(title="Poorani Engineering API")

# CORS setup for Vercel and Localhost
# Note: browsers disallow allow_credentials=True when allow_origins=["*"].
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]
ALLOW_CREDENTIALS = "*" not in ALLOWED_ORIGINS

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=ALLOW_CREDENTIALS,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


class Product(BaseModel):
    id: str
    name: str
    category: str
    description: str
    price: Optional[float] = None
    image_url: str       # Backward-compatible optimized gallery URL
    thumbnail_url: str   # Small optimized thumbnail URL
    gallery_url: str     # Medium optimized gallery card URL
    full_url: str        # High-res optimized lightbox URL
    specifications: dict


# ---------------------------------------------------------------------------
# Customer Enquiry & Callback Request Models / Validation
# ---------------------------------------------------------------------------
ALLOWED_CALLBACK_SLOTS = (
    "09:30 AM - 11:00 AM",
    "11:00 AM - 01:00 PM",
    "02:00 PM - 04:00 PM",
    "04:00 PM - 06:00 PM",
    "06:00 PM - 07:30 PM",
)

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
MOBILE_REGEX = re.compile(r"^\+?[0-9]{10,15}$")
CONTROL_CHARS_REGEX = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize_single_line(value: str) -> str:
    cleaned = CONTROL_CHARS_REGEX.sub("", value).strip()
    return re.sub(r"\s+", " ", cleaned)


def sanitize_multiline(value: str) -> str:
    cleaned = CONTROL_CHARS_REGEX.sub("", value).replace("\r\n", "\n").replace("\r", "\n")
    return cleaned.strip()


def normalize_mobile(value: str) -> str:
    stripped = re.sub(r"[\s\-()]+", "", value.strip())
    if not MOBILE_REGEX.match(stripped):
        raise ValueError("Please enter a valid mobile number (10 to 15 digits).")
    digits_only = stripped.lstrip("+")
    if len(set(digits_only)) == 1:
        raise ValueError("Please enter a valid mobile number.")
    if not stripped.startswith("+") and len(digits_only) == 10 and digits_only[0] not in "6789":
        raise ValueError("Please enter a valid 10-digit Indian mobile number starting with 6-9, or include your country code (e.g. +91).")
    return stripped


class ProductEnquiryRequest(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=120)
    mobile_number: str = Field(..., min_length=10, max_length=20)
    email: Optional[str] = Field(default=None, max_length=180)
    product_name: str = Field(..., min_length=2, max_length=200)
    quantity: Optional[int] = Field(default=None, ge=1, le=100000)
    additional_requirements: Optional[str] = Field(default=None, max_length=1500)

    @field_validator("customer_name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = sanitize_single_line(v)
        if len(cleaned) < 2:
            raise ValueError("Customer name must be at least 2 characters.")
        return cleaned

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        return normalize_mobile(v)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = sanitize_single_line(v)
        if not cleaned:
            return None
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned.lower()

    @field_validator("product_name")
    @classmethod
    def validate_product_name(cls, v: str) -> str:
        cleaned = sanitize_single_line(v)
        if len(cleaned) < 2:
            raise ValueError("Product name is required.")
        return cleaned

    @field_validator("additional_requirements")
    @classmethod
    def validate_notes(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = sanitize_multiline(v)
        return cleaned or None


class CallbackRequest(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=120)
    mobile_number: str = Field(..., min_length=10, max_length=20)
    preferred_callback_time: str = Field(..., min_length=2, max_length=100)
    reason: Optional[str] = Field(default=None, max_length=1500)

    @field_validator("customer_name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = sanitize_single_line(v)
        if len(cleaned) < 2:
            raise ValueError("Customer name must be at least 2 characters.")
        return cleaned

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        return normalize_mobile(v)

    @field_validator("preferred_callback_time")
    @classmethod
    def validate_callback_time(cls, v: str) -> str:
        cleaned = sanitize_single_line(v)
        if cleaned not in ALLOWED_CALLBACK_SLOTS:
            raise ValueError(
                f"Please select a valid callback time slot: {', '.join(ALLOWED_CALLBACK_SLOTS)}."
            )
        return cleaned

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = sanitize_multiline(v)
        return cleaned or None


class CustomerRequestResponse(BaseModel):
    id: str
    request_type: str
    status: str
    created_at: Optional[str] = None
    message: str


def insert_customer_request(record: dict) -> dict:
    try:
        client = get_supabase()
    except RuntimeError as exc:
        print(f"Supabase unavailable: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Request service is temporarily unavailable. Please call us directly or try again shortly.",
        )

    try:
        result = client.table("customer_requests").insert(record).execute()
        rows = getattr(result, "data", None) or []
        if not rows:
            raise RuntimeError("Supabase insert returned no rows.")
        return rows[0]
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Supabase insert error ({record.get('request_type')}): {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to save your request right now. Please try again or contact us by phone.",
        )


# ---------------------------------------------------------------------------
# Admin Authentication & Management Endpoints (stdlib HMAC signed tokens)
# ---------------------------------------------------------------------------
ALLOWED_REQUEST_STATUSES = ("New", "Contacted", "In Progress", "Completed", "Closed")
ADMIN_TOKEN_TTL_SEC = 12 * 60 * 60  # 12 hours


def get_admin_password() -> str:
    pw = os.getenv("ADMIN_PASSWORD", "").strip()
    if not pw:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin access is not configured yet. Please set ADMIN_PASSWORD in the backend environment variables.",
        )
    return pw


def _sign_admin_payload(payload_b64: str, secret: str) -> str:
    sig = hmac.new(
        secret.encode("utf-8"),
        payload_b64.encode("utf-8"),
        hashlib.sha256,
    ).digest()
    return base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")


def create_admin_token(secret: str) -> Tuple[str, int]:
    expires_at = int(time.time()) + ADMIN_TOKEN_TTL_SEC
    payload_bytes = json.dumps({"role": "admin", "exp": expires_at}, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).decode("ascii").rstrip("=")
    signature = _sign_admin_payload(payload_b64, secret)
    return f"{payload_b64}.{signature}", expires_at


def verify_admin_token(authorization: Optional[str] = Header(default=None)) -> None:
    secret = get_admin_password()
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin authentication required.",
        )
    token = authorization[7:].strip()
    if "." not in token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin token.",
        )
    payload_b64, provided_sig = token.split(".", 1)
    expected_sig = _sign_admin_payload(payload_b64, secret)
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired admin session. Please log in again.",
        )
    try:
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()) or payload.get("role") != "admin":
            raise ValueError("expired")
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin session expired. Please log in again.",
        )


class AdminLoginRequest(BaseModel):
    password: str = Field(..., min_length=1, max_length=200)


class AdminStatusUpdateRequest(BaseModel):
    status: str

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        cleaned = sanitize_single_line(v)
        if cleaned not in ALLOWED_REQUEST_STATUSES:
            raise ValueError(
                f"Invalid status. Allowed values: {', '.join(ALLOWED_REQUEST_STATUSES)}."
            )
        return cleaned


# ---------------------------------------------------------------------------
# In-memory TTL caches (zero extra dependencies, free-tier friendly)
# ---------------------------------------------------------------------------
FOLDER_CACHE_TTL_SEC = 600   # 10 minutes
PRODUCT_CACHE_TTL_SEC = 300  # 5 minutes
MAX_PRODUCT_CACHE_ENTRIES = 200

_cache_lock = threading.Lock()
_folder_cache: Tuple[float, List[Dict[str, str]]] = (0.0, [])
_product_cache: Dict[str, Tuple[float, Union[dict, list]]] = {}


def normalize_name(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum())


def build_cloudinary_url(secure_url: str, transformation: str) -> str:
    """
    Insert Cloudinary transformation parameters right after `/image/upload/`.
    Preserves version segment (v<timestamp>) and original asset intact.
    """
    marker = "/image/upload/"
    if not secure_url or marker not in secure_url:
        return secure_url
    prefix, suffix = secure_url.split(marker, 1)
    return f"{prefix}{marker}{transformation}/{suffix}"


def escape_search_value(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')


def to_product(res: dict, actual_folder: str, category: str) -> dict:
    secure_url = res["secure_url"]
    display_name = actual_folder.replace("_", " ").replace("-", " ").title()

    thumbnail_url = build_cloudinary_url(
        secure_url, "f_auto,q_auto:eco,c_fill,g_auto,w_200,h_160"
    )
    card_url = build_cloudinary_url(
        secure_url, "f_auto,q_auto,c_limit,w_480"
    )
    gallery_url = build_cloudinary_url(
        secure_url, "f_auto,q_auto,c_limit,w_800"
    )
    full_url = build_cloudinary_url(
        secure_url, "f_auto,q_auto:good,c_limit,w_1600"
    )

    return {
        "id": res["public_id"],
        "name": f"{display_name} Unit",
        "category": category,
        "description": f"Premium {display_name} manufactured by Poorani Engineering Works.",
        "image_url": gallery_url,
        "thumbnail_url": thumbnail_url,
        "card_url": card_url,
        "gallery_url": gallery_url,
        "full_url": full_url,
        "specifications": {"material": "SS304", "origin": "Salem, India"},
    }


def extract_folder_name(res: dict, fallback_name: str = "") -> str:
    asset_folder = res.get("asset_folder") or ""
    if asset_folder:
        parts = asset_folder.split("/")
        if len(parts) >= 2:
            return parts[1]
        return parts[0]

    public_id = res.get("public_id") or ""
    parts = public_id.split("/")
    if len(parts) >= 2:
        return parts[1]
    return fallback_name


def get_product_subfolders() -> List[Dict[str, str]]:
    """
    Cache subfolders inside `products/` using Cloudinary SDK's `api.subfolders`.
    """
    global _folder_cache
    now = time.time()
    with _cache_lock:
        ts, cached = _folder_cache
        if cached and (now - ts) < FOLDER_CACHE_TTL_SEC:
            return cached

    folders: List[Dict[str, str]] = []
    next_cursor: Optional[str] = None

    while True:
        kwargs = {"max_results": 500}
        if next_cursor:
            kwargs["next_cursor"] = next_cursor
        resp = cloudinary.api.subfolders("products", **kwargs)
        for f in resp.get("folders", []):
            name = f.get("name", "")
            path = f.get("path", f"products/{name}")
            folders.append(
                {
                    "name": name,
                    "path": path,
                    "normalized": normalize_name(name),
                }
            )
        next_cursor = resp.get("next_cursor")
        if not next_cursor:
            break

    with _cache_lock:
        _folder_cache = (now, folders)

    return folders


# Explicit category aliases where public route spelling differs from Cloudinary folder name.
# Preserves public routes (e.g. /explore/Trolly) and existing Cloudinary folders (products/Trolley).
CATEGORY_ALIASES: Dict[str, str] = {
    "trolly": "trolley",
}


def resolve_category_target(category: str) -> str:
    normalized = normalize_name(category)
    return CATEGORY_ALIASES.get(normalized, normalized)


def match_folders(target_category: str, folders: List[Dict[str, str]]) -> List[Dict[str, str]]:
    target = resolve_category_target(target_category)
    if not target:
        return []
    return [
        f
        for f in folders
        if f["normalized"] and (f["normalized"] in target or target in f["normalized"])
    ]


def search_category_resources(
    matched_folders: List[Dict[str, str]],
    limit: int,
    cursor: Optional[str],
) -> Tuple[List[Tuple[dict, str]], Optional[str]]:
    # Verified on this Cloudinary account (Dynamic Folder Mode):
    # `folder:"products/..."` matches uploaded assets cleanly.
    folder_clauses = [
        f'folder:"{escape_search_value(f["path"])}"' for f in matched_folders
    ]
    expression = f"({' OR '.join(folder_clauses)}) AND resource_type:image"

    query = (
        cloudinary.Search()
        .expression(expression)
        .sort_by("public_id", "asc")
        .max_results(limit)
    )
    if cursor:
        query = query.next_cursor(cursor)

    result = query.execute()
    resources = result.get("resources", [])
    next_cursor = result.get("next_cursor")

    fallback_name = matched_folders[0]["name"] if matched_folders else ""
    paired = [(res, extract_folder_name(res, fallback_name)) for res in resources]
    return paired, next_cursor


def fallback_scan_category(category: str) -> List[Tuple[dict, str]]:
    """
    Fallback if `api.subfolders('products')` fails.
    Paginates through all `products/*` images safely beyond the 500 cap.
    """
    target = resolve_category_target(category)
    paired: List[Tuple[dict, str]] = []
    next_cursor: Optional[str] = None

    while True:
        query = (
            cloudinary.Search()
            .expression("folder:products/* AND resource_type:image")
            .sort_by("public_id", "asc")
            .max_results(500)
        )
        if next_cursor:
            query = query.next_cursor(next_cursor)

        result = query.execute()
        for res in result.get("resources", []):
            actual_folder = extract_folder_name(res)
            norm_folder = normalize_name(actual_folder)
            if norm_folder and (norm_folder in target or target in norm_folder):
                paired.append((res, actual_folder))

        next_cursor = result.get("next_cursor")
        if not next_cursor:
            break

    return paired


def set_product_cache(key: str, value: Union[dict, list], now: float) -> None:
    with _cache_lock:
        if len(_product_cache) >= MAX_PRODUCT_CACHE_ENTRIES:
            expired_keys = [
                k for k, (ts, _) in _product_cache.items()
                if (now - ts) >= PRODUCT_CACHE_TTL_SEC
            ]
            for k in expired_keys:
                _product_cache.pop(k, None)
            if len(_product_cache) >= MAX_PRODUCT_CACHE_ENTRIES:
                oldest_key = min(_product_cache, key=lambda k: _product_cache[k][0])
                _product_cache.pop(oldest_key, None)
        _product_cache[key] = (now, value)


@app.get("/")
async def root():
    cloud_status = "Connected" if CLOUDINARY_CONFIGURED else "Warning: No Cloudinary"
    db_status = "Connected" if supabase_client is not None else "Warning: No Supabase"
    return {
        "message": "Welcome to Poorani Engineering API",
        "cloudinary_status": cloud_status,
        "supabase_status": db_status,
        "environment": "Production" if os.getenv("RENDER") else "Development",
    }


@app.api_route("/health", methods=["GET", "HEAD"])
async def health():
    return {
        "status": "healthy",
        "message": "Poorani Engineering Backend is running",
    }


@app.get("/api/products")
async def get_products(
    response: Response,
    category: Optional[str] = None,
    limit: int = Query(default=24, ge=1, le=100),
    cursor: Optional[str] = None,
    paginated: bool = False,
):
    response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=600"

    if not category:
        sample = [
            {
                "id": "1",
                "name": "SS Cooking Range",
                "category": "Hostel",
                "description": "Heavy-duty range.",
                "image_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=800&auto=format&q=80",
                "thumbnail_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=200&auto=format&q=60",
                "card_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=480&auto=format&q=75",
                "gallery_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=800&auto=format&q=80",
                "full_url": "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=1600&auto=format&q=80",
                "specifications": {"material": "SS304"},
            }
        ]
        if paginated:
            return {"items": sample, "next_cursor": None, "has_more": False}
        return sample

    if not CLOUDINARY_CONFIGURED:
        response.headers["Cache-Control"] = "no-store"
        if paginated:
            return {"items": [], "next_cursor": None, "has_more": False}
        return []

    cache_key = f"{normalize_name(category)}|{limit}|{cursor or ''}|{paginated}"
    now = time.time()
    with _cache_lock:
        cached_entry = _product_cache.get(cache_key)
        if cached_entry and (now - cached_entry[0]) < PRODUCT_CACHE_TTL_SEC:
            return cached_entry[1]

    try:
        items: List[dict] = []
        next_cursor: Optional[str] = None

        try:
            folders = get_product_subfolders()
            matched = match_folders(category, folders)
            if not matched:
                payload = (
                    {"items": [], "next_cursor": None, "has_more": False}
                    if paginated
                    else []
                )
                set_product_cache(cache_key, payload, now)
                return payload

            if paginated:
                paired, next_cursor = search_category_resources(matched, limit, cursor)
                items = [to_product(res, folder, category) for res, folder in paired]
            else:
                # Backward-compatible mode: paginate through all items in matched category folders only
                page_cursor: Optional[str] = None
                all_paired: List[Tuple[dict, str]] = []
                while True:
                    paired, page_cursor = search_category_resources(matched, 100, page_cursor)
                    all_paired.extend(paired)
                    if not page_cursor:
                        break
                items = [to_product(res, folder, category) for res, folder in all_paired]
        except Exception as folder_err:
            print(f"WARNING: Subfolder search failed, using fallback scan: {folder_err}")
            paired = fallback_scan_category(category)
            items = [to_product(res, folder, category) for res, folder in paired]
            next_cursor = None

        payload = (
            {
                "items": items,
                "next_cursor": next_cursor,
                "has_more": bool(next_cursor),
            }
            if paginated
            else items
        )

        set_product_cache(cache_key, payload, now)
        return payload

    except Exception as e:
        print(f"API Search Error: {str(e)}")
        response.status_code = 502
        response.headers["Cache-Control"] = "no-store"
        return (
            {
                "items": [],
                "next_cursor": None,
                "has_more": False,
                "error": "Failed to fetch products from Cloudinary",
            }
            if paginated
            else {"error": "Failed to fetch products from Cloudinary"}
        )


@app.post(
    "/api/enquiries",
    response_model=CustomerRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_product_enquiry(payload: ProductEnquiryRequest, response: Response):
    response.headers["Cache-Control"] = "no-store"
    record = {
        "request_type": "product_enquiry",
        "customer_name": payload.customer_name,
        "mobile_number": payload.mobile_number,
        "email": payload.email,
        "product_name": payload.product_name,
        "quantity": payload.quantity,
        "preferred_callback_time": None,
        "additional_requirements": payload.additional_requirements,
        "status": "New",
    }
    saved = insert_customer_request(record)
    return CustomerRequestResponse(
        id=str(saved["id"]),
        request_type=saved.get("request_type", "product_enquiry"),
        status=saved.get("status", "New"),
        created_at=saved.get("created_at"),
        message="Thank you! Your product enquiry has been submitted. Our team will contact you shortly.",
    )


@app.post(
    "/api/callback-requests",
    response_model=CustomerRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_callback_request(payload: CallbackRequest, response: Response):
    response.headers["Cache-Control"] = "no-store"
    record = {
        "request_type": "callback_request",
        "customer_name": payload.customer_name,
        "mobile_number": payload.mobile_number,
        "email": None,
        "product_name": None,
        "quantity": None,
        "preferred_callback_time": payload.preferred_callback_time,
        "additional_requirements": payload.reason,
        "status": "New",
    }
    saved = insert_customer_request(record)
    return CustomerRequestResponse(
        id=str(saved["id"]),
        request_type=saved.get("request_type", "callback_request"),
        status=saved.get("status", "New"),
        created_at=saved.get("created_at"),
        message="Thank you! Your callback request has been received. We will call you at your preferred time.",
    )


@app.post("/api/admin/login")
async def admin_login(payload: AdminLoginRequest, response: Response):
    response.headers["Cache-Control"] = "no-store"
    configured_password = get_admin_password()
    if not hmac.compare_digest(payload.password, configured_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect admin password.",
        )
    token, expires_at = create_admin_token(configured_password)
    return {
        "token": token,
        "expires_at": expires_at,
    }


@app.get("/api/admin/requests")
async def list_customer_requests(
    response: Response,
    request_type: Optional[str] = Query(default=None),
    req_status: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None, max_length=120),
    _: None = Depends(verify_admin_token),
):
    response.headers["Cache-Control"] = "no-store"
    try:
        client = get_supabase()
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured on the server.",
        )

    try:
        result = (
            client.table("customer_requests")
            .select("*")
            .order("created_at", desc=True)
            .limit(1000)
            .execute()
        )
        all_rows: List[dict] = getattr(result, "data", None) or []
    except Exception as exc:
        print(f"Supabase fetch error (admin): {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to load customer requests from the database.",
        )

    counts = {
        "total": len(all_rows),
        "enquiries": sum(1 for r in all_rows if r.get("request_type") == "product_enquiry"),
        "callbacks": sum(1 for r in all_rows if r.get("request_type") == "callback_request"),
        "new_count": sum(1 for r in all_rows if r.get("status") == "New"),
        "completed_count": sum(
            1 for r in all_rows if r.get("status") in ("Completed", "Closed")
        ),
    }

    filtered = all_rows
    if request_type and request_type in ("product_enquiry", "callback_request"):
        filtered = [r for r in filtered if r.get("request_type") == request_type]
    if req_status and req_status in ALLOWED_REQUEST_STATUSES:
        filtered = [r for r in filtered if r.get("status") == req_status]
    if search and search.strip():
        needle = search.strip().lower()
        filtered = [
            r
            for r in filtered
            if any(
                needle in str(r.get(field) or "").lower()
                for field in (
                    "customer_name",
                    "mobile_number",
                    "email",
                    "product_name",
                    "preferred_callback_time",
                    "additional_requirements",
                    "id",
                )
            )
        ]

    return {
        "items": filtered,
        "counts": counts,
    }


@app.patch("/api/admin/requests/{request_id}/status")
async def update_customer_request_status(
    request_id: UUID,
    payload: AdminStatusUpdateRequest,
    response: Response,
    _: None = Depends(verify_admin_token),
):
    response.headers["Cache-Control"] = "no-store"
    try:
        client = get_supabase()
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured on the server.",
        )

    try:
        result = (
            client.table("customer_requests")
            .update({"status": payload.status})
            .eq("id", str(request_id))
            .execute()
        )
        rows = getattr(result, "data", None) or []
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Customer request not found.",
            )
        return {"item": rows[0]}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Supabase update error (admin): {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to update request status.",
        )


@app.delete("/api/admin/requests/{request_id}")
async def delete_customer_request(
    request_id: UUID,
    response: Response,
    _: None = Depends(verify_admin_token),
):
    response.headers["Cache-Control"] = "no-store"
    try:
        client = get_supabase()
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured on the server.",
        )

    try:
        result = (
            client.table("customer_requests")
            .delete()
            .eq("id", str(request_id))
            .execute()
        )
        rows = getattr(result, "data", None) or []
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Customer request not found.",
            )
        return {"deleted": True, "id": str(request_id)}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Supabase delete error (admin): {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to delete customer request.",
        )


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
