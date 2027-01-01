from typing import Optional
from supabase import create_client, Client
import os
from dotenv import load_dotenv

# Load root .env if present (local dev), while prioritizing system env vars (Render)
env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")
if os.path.exists(env_path):
    load_dotenv(env_path)
else:
    load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

supabase: Optional[Client] = None

if SUPABASE_URL and SUPABASE_KEY:
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
else:
    print("WARNING: Supabase environment variables not set. Customer request endpoints will return 503.")


def get_supabase() -> Client:
    if not supabase:
        raise RuntimeError("Supabase environment variables not configured.")
    return supabase
