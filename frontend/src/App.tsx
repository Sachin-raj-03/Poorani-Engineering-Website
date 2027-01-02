import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Routes, Route, useNavigate, useParams, useLocation, Link } from 'react-router-dom';

const VERSION = "1.0.5-DEBUG";
import { 
  Menu, X, Phone, PhoneCall, Mail, MapPin, Search,
  ArrowRight, CheckCircle2, 
  Send, Factory, Package, Users, Building2, MessageSquare, Clock,
  ChevronLeft, ChevronRight, ShoppingCart, Info, Activity, Flame, Shield,
  Sun, Moon
} from 'lucide-react';
import { GlowingEffect } from "@/components/ui/glowing-effect";
import { Footer } from "@/components/ui/footer-section";
import NavMenu from "@/components/ui/menu-hover-effects";
import {
  CustomerRequestProvider,
  useCustomerRequests,
} from "@/components/CustomerRequestModals";
import AdminDashboard from "@/components/AdminDashboard";
import { SEO } from "@/components/SEO";
import {
  CATEGORY_SEO_MAP,
  LOCAL_BUSINESS_SCHEMA,
  STATIC_PAGES_SEO,
  buildBreadcrumbSchema,
  getCanonicalUrl,
  getCategorySeo,
} from "@/seo/seoConfig";
import {
  Stories,
  StoriesContent,
  Story,
  StoryAuthor,
  StoryAuthorImage,
  StoryAuthorName,
  StoryImage,
  StoryOverlay,
  StoryTitle,
} from '@/components/ui/stories-carousel';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const GALLERY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const GALLERY_PAGE_SIZE = 24;

interface ProductItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  image_url: string;
  thumbnail_url?: string;
  card_url?: string;
  gallery_url?: string;
  full_url?: string;
  specifications?: Record<string, string>;
}

interface PaginatedProductsResponse {
  items: ProductItem[];
  next_cursor: string | null;
  has_more: boolean;
}

const getCacheKey = (category: string) =>
  `pew_gallery_v1_${category.toLowerCase().trim()}`;

const readGalleryCache = (category: string): PaginatedProductsResponse | null => {
  try {
    const raw = sessionStorage.getItem(getCacheKey(category));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: PaginatedProductsResponse };
    if (Date.now() - parsed.ts > GALLERY_CACHE_TTL_MS) {
      sessionStorage.removeItem(getCacheKey(category));
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
};

const writeGalleryCache = (category: string, data: PaginatedProductsResponse) => {
  try {
    sessionStorage.setItem(
      getCacheKey(category),
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

const shouldLoadFullSlide = (index: number, active: number, total: number) => {
  if (total <= 3) return true;
  const diff = Math.abs(index - active);
  return diff <= 1 || diff === total - 1;
};

async function fetchWithRetry(
  url: string,
  signal: AbortSignal,
  timeoutMs = 45000,
  retries = 1
): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const timeoutController = new AbortController();
    const onParentAbort = () => timeoutController.abort();
    signal.addEventListener("abort", onParentAbort, { once: true });
    const timer = window.setTimeout(() => timeoutController.abort(), timeoutMs);

    try {
      const res = await fetch(url, { signal: timeoutController.signal });
      if (
        (res.status === 502 || res.status === 503 || res.status === 504) &&
        attempt < retries
      ) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return res;
    } catch (err) {
      if (signal.aborted) throw err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", onParentAbort);
    }
  }
  throw new Error("Request failed");
}

const LightboxImage = ({
  src,
  fallbackSrc,
  alt,
  isActive,
}: {
  src: string;
  fallbackSrc?: string;
  alt: string;
  isActive: boolean;
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retried, setRetried] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(src);
  const retryTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    setRetried(false);
    setCurrentSrc(src);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div className="w-[80vw] max-w-md h-[40vh] rounded-3xl border border-border bg-secondary flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Package className="w-10 h-10 opacity-40" />
        <p className="text-xs font-black uppercase tracking-widest">
          Failed to load image
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex items-center justify-center min-h-[240px]">
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-10 h-10 border-4 border-border border-t-primary rounded-full animate-spin" />
        </div>
      )}
      <img
        src={currentSrc}
        alt={alt}
        loading={isActive ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={isActive ? "high" : "auto"}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!retried) {
            setRetried(true);
            retryTimerRef.current = window.setTimeout(() => {
              const sep = src.includes("?") ? "&" : "?";
              setCurrentSrc(`${src}${sep}_r=1`);
            }, 600);
          } else if (fallbackSrc && currentSrc !== fallbackSrc) {
            setCurrentSrc(fallbackSrc);
          } else {
            setFailed(true);
          }
        }}
        className={`max-w-full max-h-[75vh] lg:max-h-[80vh] object-contain rounded-3xl shadow-[0_0_100px_rgba(37,99,235,0.1)] border border-border transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
};

interface CategoryCardProps {
  title: string;
  img: string;
  img480?: string;
  width?: number;
  height?: number;
  altText?: string;
  items?: string[];
  icon: React.ElementType;
  onExplore?: () => void;
}



const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { openCallbackModal } = useCustomerRequests();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { name: 'Home', href: '/', isExternal: true },
    { name: 'Products', href: '/#products', isExternal: false },
    { name: 'About Us', href: '/about', isExternal: true },
    { name: 'Privacy Policy', href: '/privacy', isExternal: true },
    { name: 'Terms & Conditions', href: '/terms', isExternal: true },
    { name: 'Enquiry', href: '/#inquiry', isExternal: false },
    { name: 'Request a Callback', href: '#callback', isExternal: false },
  ];

  return (
    <nav className={`fixed w-full z-50 transition-all duration-500 ${
      isScrolled ? 'bg-background/90 backdrop-blur-md border-b border-border py-3 shadow-sm' : 'bg-transparent py-5'
    }`}>
      <div className="w-full pl-[10px] pr-6 md:pr-12 flex justify-between items-center relative">
        <Link 
          to="/" 
          className="flex items-center gap-4 z-10 hover:opacity-80 transition-opacity"
        >
          <img
            src="/Logo_bg/l1.webp"
            alt="Poorani Engineering Works emblem"
            width={478}
            height={483}
            decoding="async"
            className="w-12 h-12 md:w-20 md:h-20 object-contain"
          />
          <img
            src="/Logo_bg/l2.webp"
            alt="Poorani Engineering Works wordmark"
            width={860}
            height={190}
            decoding="async"
            className="h-10 md:h-16 object-contain brightness-110"
          />
        </Link>

        <div className="flex items-center gap-6 self-center">
          <NavMenu 
            tabs={navLinks} 
            onTabClick={(tab) => {
              if (tab.href === '#callback') {
                openCallbackModal();
              } else if (tab.isExternal) {
                navigate(tab.href);
              } else {
                window.location.href = tab.href;
              }
            }}
          />
        </div>
      </div>
    </nav>
  );
};

const CategoryPage = () => {
  const { categoryName } = useParams();
  const navigate = useNavigate();
  const { openEnquiryModal, openCallbackModal } = useCustomerRequests();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [slowServer, setSlowServer] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [carouselApi, setCarouselApi] = useState<CarouselApi | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const loadMoreControllerRef = React.useRef<AbortController | null>(null);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Unique on-page descriptions for all 36 categories (strictly grounded in verified product facts)
  const categoryDescriptions: Record<string, string> = {
    "Display counter": "Poorani Engineering manufactures stainless steel display counters in Salem for bakeries, sweet shops and retail stores across Tamil Nadu. Available in SS 304 and SS 202 grades with a heavy-duty frame, mirror, matte or brushed finish and glass display panels, these multi-shelf counters keep food items organized and clearly visible. Optional LED display lighting helps present cakes, sweets and snacks neatly while remaining easy to clean for daily service. Standard sizing and custom dimensions can be ordered directly from our Salem facility.",
    "Snacks counter": "Designed for busy bakeries, snack shops and daily food service, our stainless steel snacks counters combine practical display space with easy-to-clean storage shelves. Manufactured at our Salem unit by Poorani Engineering in SS 304 and SS 202 grades, each counter offers a professional mirror or matte finish with durable construction suited to continuous customer handling and optional LED lighting. Custom sizes can be tailored to your shop layout for commercial buyers throughout Tamil Nadu. Visit us in Salem or enquire to discuss your exact requirements.",
    "Dining table": "Built for hotels, restaurants, bakeries, hostels and canteens, our dining tables offer dependable strength, stability and simple daily maintenance. Manufactured and supplied from Salem across Tamil Nadu, these tables are available in SS 304 and SS 202 grades with top options including stainless steel, granite or glass. An anti-wobble base, smooth safety edges and heat-resistant, rust-proof surfaces make them suitable for heavy institutional seating. Standard 4-seater bakery, 4-seater restaurant and 6-seater restaurant sizes are offered, with custom dimensions available on request.",
    "Chair": "Poorani Engineering supplies sturdy commercial chairs intended for dining areas, schools, hostels and everyday business environments. Built for lasting support, practical comfort and low-effort cleaning, these seating solutions pair neatly with dining tables and institutional layouts. Whether you are outfitting a new canteen, bakery seating area or school dining hall, we welcome both wholesale and retail enquiries at our Salem facility and supply customers across Tamil Nadu. Contact our team to confirm current chair styles, material options and custom order quantities.",
    "Tea stall": "Our stainless steel tea stall counters are built to handle heat, spills and fast-paced beverage service in tea shops, cafes and commercial kitchens. Produced at our Salem workshop using SS 304 or SS 202 grade steel, each counter provides a compact yet functional work surface, under-counter storage and dedicated provision for a gas cylinder. A matt or mirror finish keeps the exterior clean and presentable throughout the day. Custom layouts and dimensions can be fabricated to suit your space and supplied to customers throughout Tamil Nadu.",
    "Juice stall": "Created for clean and efficient beverage preparation, our stainless steel juice stall counters feature a hygienic, food-safe work surface that resists moisture and fruit acids. Built by Poorani Engineering in Salem in SS 304 and SS 202 grades, these compact counters support organized fruit prep, blending and serving while staying easy to wipe down between orders. Storage options and dimensions can be customized to match your cafe, bakery or food court layout. Contact us in Salem for supply across Tamil Nadu.",
    "Working table": "A reliable prep surface is essential in every commercial kitchen, bakery and hostel. Our stainless steel working tables are crafted at our Salem workshop using heavy-duty SS 304 or SS 202 construction with a sound-deadened work top, reinforced under-shelf for utensils or ingredients, and adjustable bullet feet for steady leveling on uneven floors. Designed for standard kitchen height, the corrosion- and scratch-resistant finish simplifies routine sanitation. Custom lengths and widths are available to fit Tamil Nadu commercial kitchens.",
    "Hand wash Sink": "Maintain strict kitchen and workplace hygiene with our pure SS 304 hand wash sinks, manufactured in Salem for commercial kitchens, hotels, bakeries and institutions. Built with a deep bowl, integrated splash-guard back and anti-clogging drain system, each unit offers smooth mirror-finish surfaces that are simple to clean and resist corrosion. Choose from single-tap up to multi-tap layouts in either wall-mounted or floor-standing configurations to suit your facility. We accept custom size requests and supply across Tamil Nadu.",
    "Dosa Kal": "Our commercial stainless steel dosa kal (dosa tawa) is built for continuous high-heat cooking in hotels, restaurants and commercial kitchens. Each unit combines a heavy-duty SS 304 or SS 202 frame with a thick polished MS or cast iron cooking plate, industrial high-pressure burners, independent burner controls and a built-in waste oil collection trough for cleaner operation. Engineered for even heat distribution across the plate, standard and custom sizes are manufactured in Salem and supplied by Poorani Engineering across Tamil Nadu.",
    "Bainmarie counter": "Keep cooked dishes warm and ready for buffet or canteen service with our insulated SS 304 bainmarie (bain marie) counters. Manufactured in Salem by Poorani Engineering, each unit uses a hot water bath heating system with an SS 304 water tank, thermostat temperature control and an insulated body for reliable heat retention. Standard G/N pan compatibility simplifies refilling and cleaning during peak hours. Available in 4-bowl, 6-bowl and 8-bowl configurations—as well as custom sizes—for catering and hotels across Tamil Nadu.",
    "Oven": "Poorani Engineering supplies commercial deck ovens designed for bakeries and hotel kitchens that need steady baking heat and dependable batch output. Built with a stainless steel and MS exterior, insulated body, high-grade heating elements and analog temperature controls supporting 250–400°C, these ovens focus on heat retention and straightforward daily operation. Standard 9-tray, 12-tray and 16-tray models are available alongside custom sizing options. Visit our Salem location or contact us to arrange supply for bakeries throughout Tamil Nadu.",
    "Cake machine": "Built for bakeries and confectionery kitchens, our commercial cake mixing machines feature planetary mixing action, an SS 304 mixing bowl and tools, an industrial motor and a safety guard over a sturdy base that helps control vibration. Available in manual and 4-speed gear operation in 10 kg and 20 kg sizes, these cake mixers simplify regular batter and cream preparation with easy-to-clean components. Poorani Engineering supplies cake machines from Salem to bakeries and food businesses across Tamil Nadu.",
    "Domixer": "Our commercial stainless steel dough mixer—commonly known as a domixer or dough kneader—is designed for intensive daily kneading in bakeries, hotels and hostels. Featuring a stainless steel mixing bowl and arms, reinforced steel body, high-torque industrial motor and a low-maintenance belt or gear drive, the standard 40 kg capacity model helps teams prepare large dough batches consistently with reduced manual effort. Contact Poorani Engineering for product enquiries and direct supply from Salem to Tamil Nadu buyers.",
    "Triple range burner": "Designed for high-volume cooking in busy hotels, hostels and commercial kitchens, our triple range burner brings three high-efficiency, high-pressure LPG burners together on a robust SS 304 or SS 202 frame. Heavy cast iron pan supports, independent gas controls, a spillage collection tray and adjustable feet ensure stable, safe everyday cooking even with large vessels. Custom sizing can be built at our Salem workshop to fit your existing exhaust and prep layout, with supply for kitchens throughout Tamil Nadu.",
    "Hotbox": "Our commercial SS and MS hotboxes help catering teams, bakeries and food service kitchens hold prepared dishes safely at serving temperature. Built with thermal insulation, a food-safe interior, heavy-duty airtight door gaskets and a corrosion-resistant mirror finish, each unit supports strong heat retention during busy service or transport. Standard 2-tray, 4-tray, 6-tray and 8-tray capacities are offered, with custom sizes fabricated at our Salem facility and supplied to customers across Tamil Nadu.",
    "Folding table": "When your catering business or event setup needs extra table space that stores away compactly, our stainless steel folding tables deliver practical portability without sacrificing stability. Built at our Salem unit in SS 304 and SS 202 grades, each table pairs a heavy-duty rust-proof top with reinforced hinges and locking supports that make opening, folding and transport straightforward. Ideal for outdoor catering, functions and flexible kitchens, custom sizes are available for Tamil Nadu customers.",
    "Shawarma machine": "Our commercial SS 304 shawarma machines are engineered for fast food outlets and restaurants seeking clean, dependable vertical roasting. Available in single and double burner configurations, each compact counter-top unit features industrial-grade ceramic burners, motorized skewer rotation, heat control regulators and a removable drip tray for oil collection. Smooth stainless steel surfaces make end-of-day cleaning quick and hygienic. Enquire with Poorani Engineering in Salem for current availability, customization options and supply across Tamil Nadu.",
    "Double range burner": "Suited for restaurants, canteens and mid-sized commercial kitchens, our double range burner delivers two high-efficiency burners inside a heavy SS 304 or SS 202 chassis. Strong cast iron grills support heavy cookware, while ergonomic control knobs and removable spill trays help keep daily cooking controlled and clean. Built for industrial-grade stability at our Salem facility, both standard and custom dimensions are supplied to commercial kitchens throughout Tamil Nadu. Reach out to confirm burner details for your setup.",
    "Single range burner": "Ideal for boiling, simmering and large-vessel bulk cooking in commercial and catering kitchens, our single range burner provides a compact footprint on a reinforced stainless steel frame. Compatible with LPG and PNG connections, the heavy-duty single high-pressure burner is engineered to support large pots safely while keeping outer surfaces simple to wipe down after service. Manufactured in Salem by Poorani Engineering to meet everyday kitchen demands, both standard and custom sizes are supplied across Tamil Nadu.",
    "Fastfood counter": "Streamline street food, restaurant and quick-service workflows with our stainless steel fastfood (fast food) counters. Fabricated in Salem in SS 304 or SS 202 grades, each counter combines a hygienic prep and serving surface with multiple under-shelves, a heat- and rust-resistant body and optional pan integration cuts tailored to your menu. A sleek mirror or brushed finish keeps your storefront neat and welcoming for customers. Custom dimensions are available, with reliable supply across Tamil Nadu.",
    "Watercan stand": "Keep drinking water cans neat, elevated and easy to access with our stainless steel watercan (water can) stands. Built by Poorani Engineering for clean storage and everyday stability, these corrosion-resistant stands help prevent floor clutter and simplify routine cleaning in homes, offices, hostels and hotel dining areas. Whether you need a single unit or bulk quantities for an institutional space, contact our Salem team to confirm available stand styles, dimensions and supply for Tamil Nadu buyers.",
    "Design pcs": "Poorani Engineering fabricates custom stainless steel design pieces in Salem for commercial, residential and industrial spaces. Combining careful metalwork with corrosion-resistant finishes, these precision-crafted items serve both decorative and practical needs tailored to each project. Because custom pieces vary widely by application and layout, customers are encouraged to share drawings, reference photos or approximate measurements with our team—or visit our Salem facility directly—for fabrication details and supply across Tamil Nadu.",
    "Standing table": "Our stainless steel standing tables offer a clean, space-efficient solution for quick-service dining, snack shops, bakeries and flexible commercial spaces where guests stand while eating or chatting. Designed for steady balance, rust resistance and quick wipe-downs between rushes, these tables help businesses accommodate more visitors in compact areas without heavy maintenance. Manufactured and supplied by Poorani Engineering in Salem, standard and custom arrangements are available for customers across Tamil Nadu.",
    "Trolly": "Move ingredients, trays, utensils and prepared food efficiently around busy kitchens with our stainless steel trolleys. Unlike fixed storage racks, trolleys are designed for smooth mobility across bakeries, hotels, hostels and industrial workspaces while keeping surfaces organized, corrosion-resistant and simple to sanitize. Built to handle daily movement in demanding environments, Poorani Engineering manufactures and supplies trolleys from Salem across Tamil Nadu. Visit us or enquire directly to discuss your required layout and tray arrangement.",
    "Racks": "Organize vessels, bakery trays, provisions and tools efficiently with our fixed stainless steel storage racks. Built at our Salem unit for commercial kitchens, bakeries, hostels and industrial workspaces, these sturdy racks focus on maximizing vertical storage space with corrosion-resistant surfaces that wipe down cleanly for hygienic daily use. Distinct from mobile trolleys, storage racks provide dependable stationary shelving tailored to your wall or store-room footprint. Contact Poorani Engineering for wholesale or retail supply within Tamil Nadu.",
    "Panipuri stall": "Poorani Engineering manufactures custom panipuri (pani puri) stalls in Salem for street vendors and commercial food businesses across Tamil Nadu. Designed for practical counter organization, neat customer presentation and straightforward cleaning after daily service, each stall can be discussed around your serving workflow and space requirements. Whether you are starting a new venture or upgrading an existing setup, visit our Salem location or send an enquiry to review build options and custom sizing.",
    "Roadside stall": "Built to support street vendors, tea shops and snack businesses, our roadside food stalls are manufactured at Poorani Engineering in Salem for practical outdoor and semi-outdoor service. Each unit focuses on functional prep and serving layout, easy daily cleaning and durable fabrication suited to regular business hours. Because roadside setups vary by food type and operating space, our team works with you on custom arrangements and supplies completed stalls throughout Tamil Nadu.",
    "Lamp cage": "Protect exposed lighting fixtures in industrial bays, commercial premises and outdoor areas with our stainless steel lamp cages. Manufactured in Salem with strong build quality and corrosion-resistant metalwork, each guard helps shield bulbs and fittings against accidental knocks while maintaining practical access for servicing. Suited to both standard replacements and custom-sized lighting installations, Poorani Engineering supplies lamp cages directly from Salem to commercial and industrial customers across Tamil Nadu.",
    "Baby cradle": "Our baby cradles are built with a focus on strength, stability and easy maintenance for both home and institutional settings. Crafted carefully at Poorani Engineering in Salem, each cradle is designed to offer a dependable, smooth-finished resting frame that supports gentle everyday use and simple cleaning over time. If you are looking for a home cradle or multiple units for an institution, reach out to our team to confirm current designs, dimensions and supply options for Tamil Nadu buyers.",
    "Appam Patra(Paniyaram Adupu)": "Poorani Engineering supplies commercial appam patra and paniyaram adupu units suited to consistent, uniform cooking in restaurants, hotels and commercial kitchens. Engineered for even heat distribution and dependable daily use, these units help kitchen teams prepare batches steadily with straightforward maintenance between shifts. Available for individual buyers as well as bulk commercial orders, you can visit our Salem workshop or send an enquiry to confirm available models and supply options across Tamil Nadu.",
    "Tandoori Adupu": "Designed for hotels, restaurants and commercial kitchens serving grilled breads and tandoor dishes, our commercial tandoori adupu units are manufactured and supplied by Poorani Engineering in Salem. Built for regular high-heat kitchen operations, each unit supports reliable everyday service across busy dining schedules. Because fuel preference, kitchen placement and sizing requirements vary between kitchens, contact our team to confirm exact construction details, custom options and supply throughout Tamil Nadu.",
    "Uruli Stove": "Our commercial uruli stoves are manufactured in Salem to support large-vessel cooking in hotels, catering units, mandapams and commercial kitchens across Tamil Nadu. Built with practical stability for heavy cookware and steady heat management during high-volume preparation, these stoves suit businesses that regularly cook bulk batches. Visit our Salem facility or submit an enquiry with your vessel and burner needs so our team can share exact build options and availability.",
    "BBQ": "Poorani Engineering manufactures commercial BBQ (barbecue) units in Salem for restaurants, outdoor food setups and commercial food businesses across Tamil Nadu. Designed around practical grilling layouts and dependable construction for regular service, these units can be tailored to your operating space and menu volume. If you are planning a new outdoor grill station or upgrading your restaurant setup, contact our Salem team to discuss build options, fuel preferences and supply details.",
    "SS Door": "Our stainless steel doors offer dependable strength, corrosion resistance and a clean modern look for commercial kitchens, industrial facilities and residential entrances. Fabricated at our Salem workshop by Poorani Engineering with an emphasis on durability and minimal routine maintenance, each door can be discussed around your opening measurements and application environment. Contact us for custom fabrication enquiries, or visit our Salem location to discuss options for buyers in Tamil Nadu.",
    "Stool": "Designed for compact seating in schools, canteens, hostels, food stalls and commercial dining spaces, our stools provide sturdy, easy-to-maintain everyday support without taking up excess floor space. Unlike full-backrest chairs or attached school desk benches, stools tuck neatly under counters and dining tables to keep walkways clear during busy hours. Supplied directly from Poorani Engineering in Salem for wholesale and retail orders, reach out to confirm available heights, designs and supply across Tamil Nadu.",
    "school desk &bench": "Poorani Engineering manufactures durable school desks and benches in Salem for classrooms, schools and educational institutions across Tamil Nadu. Built with sturdy construction for daily student use, smooth finishes and straightforward cleaning, these desk-and-bench units differ from loose chairs and dining stools by combining writing surfaces and seating in one functional classroom setup. Bulk institutional requirements and custom layout discussions are welcome—visit our Salem location or enquire to plan your school furniture order."
  };

  // Technical specifications for categories
  const technicalSpecs: Record<string, {
    name: string;
    category: string;
    grade: string;
    standard: string;
    dimensions: string;
    features: string[];
  }> = {
    "Display counter": {
      name: "Display Counter",
      category: "Food & Bakery Display",
      grade: "SS 304 / 202 Grade",
      standard: "Industrial Mirror/Matt Finish",
      dimensions: "60 × 21 × 46 inches (L×W×H)\n(Custom size available as per requirement)",
      features: [
        "Multiple SS Grades (304 / 202)",
        "Heavy-duty Frame & Strong Base",
        "Mirror / Matte / Brushed Finish",
        "Glass & LED Display Options",
        "Multi-shelf Storage System",
        "Low Maintenance & Easy Cleaning"
      ]
    },
    "Tea stall": {
      name: "Tea Stall Counter",
      category: "Beverage & Commercial Kitchen",
      grade: "SS 304 / 202  Grade",
      standard: "Heat-Resistant Work Surface",
      dimensions: "60 × 30 × 30 inches (L×W×H)\n(Custom size available as per requirement)",
      features: [
        "Designed for Tea Stall & Beverage Use",
        "Compact Yet Spacious Work Area",
        "Heat & Corrosion Resistant Surface",
        "Under-counter Storage & Provision for Cylinder",
        "Matt / Mirror Finish",
        "Strong & Long-lasting Construction"
      ]
    },
    "Juice stall": {
      name: "Juice Stall Counter",
      category: "Beverage & Food Service",
      grade: "SS 304 / 202 Grade",
      standard: "Hygienic & Moisture Resistant",
      dimensions: "60 × 27 × 30 inches (L×W×H)\n(Custom size available as per requirement)",
      features: [
        "Designed for Juice & Beverage Prep",
        "Hygienic & Food-safe Surface",
        "Resistant to Moisture & Fruit Acids",
        "Compact and Efficient Workspace",
        "Customizable Design & Storage Options",
        "Strong, Durable & Long-lasting Construction"
      ]
    },
    "Snacks counter": {
      name: "Snacks Counter",
      category: "Fast Food & Snacks",
      grade: "SS 304 / 202 Grade",
      standard: "Multi-Purpose Display",
      dimensions: "48 × 24 × 30 inches (L×W×H)\n(Custom size available as per requirement)",
      features: [
        "Available in SS 304 / 202 Grades",
        "Glass Display & Storage Shelves",
        "Durable Construction for Daily Use",
        "Professional Mirror / Matte Finish",
        "Optional LED Lighting Integration",
        "Easy to Clean & Maintain"
      ]
    },
    "Dining table": {
      name: "Dining Table Top SS / Granite / Glass",
      category: "Commercial Furniture",
      grade: "SS 304 / 202 Grade",
      standard: "Heavy Duty Construction",
      dimensions: "36 × 24 × 30 inches (4-Seater Bakery Table)\n 48 × 36 × 30 inches (4-Seater Restaurant Table)\n72 × 36 × 30 inches(6-Seater Restaurant Table)\n(Custom size available as per requirement)",
      features: [
        "Premium SS 304 / 202 Grades",
        "High Load Bearing Capacity",
        "Anti-Wobble Design & Sturdy Base",
        "Rust-proof & Heat Resistant Top",
        "Smooth Edges for Safety",
        "Modern Industrial Aesthetic"
      ]
    },
    "Working table": {
      name: "SS Working Table",
      category: "Commercial Kitchen Prep",
      grade: "SS 304 / 202 Grade",
      standard: "Reinforced Work Surface",
      dimensions: "60 × 30 × 34 inches (L×W×H)\n(Custom size available as per requirement)",
      features: [
        "Heavy-duty SS 304 / 202 Construction",
        "Reinforced Under-shelf for Storage",
        "Adjustable Bullet Feet for Leveling",
        "Sound-Deadened Work Top",
        "Corrosion & Scratch Resistant",
        "Standard Kitchen Height Design"
      ]
    },
    "Hand wash Sink": {
      name: "SS Hand Wash Sink",
      category: "Sanitary & Hygiene",
      grade: "SS 304 Premium Grade",
      standard: "Deep Bowl Construction",
      dimensions: "From Single Tap to N Tap Available\n(Custom size available as per requirement)",
      features: [
        "Pure SS 304 for Superior Hygiene",
        "Deep Single Bowl Design",
        "Integrated Splash-guard Back",
        "Anti-clogging Drain System",
        "Mirror Finish for Professional Look",
        "Wall-mount or Floor-standing Options"
      ]
    },
    "Dosa Kal": {
      name: "SS Dosa Kal (Burner Included)",
      category: "Industrial Kitchen Equipment",
      grade: "SS Frame with MS/Cast Iron Top",
      standard: "High Heat Tolerance",
      dimensions: "60 × 30 × 30 inches\n48 × 30 × 30 inches\n36 × 30 × 30 inches\n(Custom size available as per requirement)",
      features: [
        "Industrial High-Pressure Burners",
        "Thick Polished MS / Cast Iron Plate",
        "Heavy Duty SS 304 / 202 Frame",
        "Waste Oil Collection Trough",
        "Independent Burner Controls",
        "Even Heat Distribution Design"
      ]
    },
    "Bainmarie counter": {
      name: "SS Bainmarie Counter",
      category: "Food Warmer & Serving",
      grade: "SS 304 Grade",
      standard: "Thermal Insulated Body",
      dimensions: "4 Bowl / 6 Bowl / 8 Bowl\n(Custom size available as per requirement)",
      features: [
        "SS 304 Construction for Water Tank",
        "Hot Water Bath Heating System",
        "Standard G/N Pan Compatibility",
        "Temperature Control Thermostat",
        "Insulated Body for Heat Retention"
      ]
    },
    "Oven": {
      name: "Commercial Deck Oven",
      category: "Bakery Equipment",
      grade: "SS & MS Exterior / Insulated Body",
      standard: "Precision Heating (250-400°C)",
      dimensions: "16 Tray / 12 Tray / 9 Tray \n(Custom size available as per requirement)",
      features: [
        "Advanced Heat Retention Design",
        "High-Grade Heating Elements",
        "Analog Temp Controls",
        "Stainless Steel Professional Exterior",
        "Large Baking Capacity"
      ]
    },
    "Cake machine": {
      name: "Commercial Cake Machine",
      category: "Bakery Equipment",
      grade: "SS Bowl",
      standard: "Manual & Gear(4-Speed)",
      dimensions: "10Kg and 20 Kg\n(Custom size available as per requirement)",
      features: [
        "Planetary Mixing Action",
        "SS 304 Mixing Bowl & Tools",
        "Powerful Industrial Motor",
        "Safety Guard Integration",
        "Sturdy Base for Vibration Control",
        "Easy-to-Clean Components"
      ]
    },
    "Domixer": {
      name: "SS Dough Mixer",
      category: "Bakery Equipment",
      grade: "SS Bowl",
      standard: "Heavy Duty",
      dimensions: "40kg Capacity",
      features: [
        "SS Mixing Bowl & Arms",
        "High Torque Industrial Motor",
        "Reinforced Steel Body",
        "Low Maintenance Belt/Gear Drive",
        "Designed for Intensive Kneading"
      ]
    },
    "Triple range burner": {
      name: "Triple Range Burner",
      category: "Industrial Kitchen",
      grade: "Heavy Duty SS Frame",
      standard: "High-Pressure LPG",
      dimensions: "72 × 24 × 30 inches (Standard)\n(Custom size available as per requirement)",
      features: [
        "Three High-Efficiency Burners",
        "Robust SS 304 / 202 Frame",
        "Heavy Cast Iron Pan Support",
        "Independent Gas Controls",
        "Spillage Collection Tray",
        "Adjustable Feet for Stability"
      ]
    },
    "Hotbox": {
      name: "SS & MS Hotbox",
      category: "Food Storage & Catering",
      grade: "SS 304 / 202",
      standard: "Heat Insulation",
      dimensions: "8 Tray / 6 Tray /4 Tray / 2 Tray\n(Custom size available as per requirement)",
      features: [
        "Thermal Insulation",
        "Interior for Food Safety",
        "Heavy Duty Airtight Door Gaskets",
        "Superior Heat Retention Performance",
        "Corrosion Resistant Mirror Finish"
      ]
    },
    "Folding table": {
      name: "SS Folding Table",
      category: "Catering & Events",
      grade: "SS 304 / 202 Grade",
      standard: "Portable Design",
      dimensions: "48 × 24 × 30 inches (Standard)\n(Custom size available as per requirement)",
      features: [
        "Heavy Duty Stainless Steel Top",
        "Space-Saving Folding Mechanism",
        "Reinforced Hinges & Locks",
        "Lightweight Yet Sturdy Build",
        "Rust-proof for Outdoor Use",
        "Easy to Transport & Store"
      ]
    },
    "Shawarma machine": {
      name: "SS Shawarma Machine",
      category: "Fast Food Equipment",
      grade: "SS 304 Body",
      standard: "Motorized Rotation",
      dimensions: "Single / Double Burner Options\n(Custom size available as per requirement)",
      features: [
        "Industrial Grade Ceramic Burners",
        "Motorized Meat Skewer Rotation",
        "Drip Tray for Oil Collection",
        "Heat Control Regulators",
        "Easy Cleaning SS Surfaces",
        "Compact Counter-top Design"
      ]
    },
    "Double range burner": {
      name: "Double Range Burner",
      category: "Industrial Kitchen",
      grade: "Heavy Duty SS Frame",
      standard: "High-Pressure Burners",
      dimensions: "36 × 18 × 30 inches (Standard)\n(Custom size available as per requirement)",
      features: [
        "Dual High-Efficiency Burners",
        "Heavy SS 304 / 202 Chassis",
        "Strong Cast Iron Grills",
        "Removable Spill Trays",
        "Ergonomic Control Knobs",
        "Industrial Grade Stability"
      ]
    },
    "Single range burner": {
      name: "Single Range Burner",
      category: "Industrial Kitchen",
      grade: "Heavy Duty SS Frame",
      standard: "LPG / PNG Compatible",
      dimensions: "24 × 24 × 16 inches (Standard)\n(Custom size available as per requirement)",
      features: [
        "Single High-Pressure Burner",
        "Reinforced SS Construction",
        "Large Vessel Support Design",
        "Portable and Compact Layout",
        "Easy-to-Clean SS Body",
        "Industrial Safety Standards"
      ]
    },
    "Fastfood counter": {
      name: "Fastfood Counter",
      category: "Fast Food & Restaurant",
      grade: "SS 304 / 202 Grade",
      standard: "Hygienic Prep Surface",
      dimensions: "60 × 30 × 34 inches (Standard)\n(Custom size available as per requirement)",
      features: [
        "Integrated Prep & Serving Area",
        "Multiple Storage Under-shelves",
        "Rust-proof & Heat Resistant Surface",
        "Optional Pan Integration Cuts",
        "Sleek Mirror / Brushed Finish",
        "Heavy Duty Load-Bearing Frame"
      ]
    }
  };

  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const categorySeo = React.useMemo(() => getCategorySeo(categoryName), [categoryName]);
  const displayCategoryName = categorySeo?.categoryName || categoryName || "";

  const commonDescription =
    categoryDescriptions[displayCategoryName] ||
    categorySeo?.description ||
    "Browse stainless steel equipment manufactured by Poorani Engineering Works in Salem, Tamil Nadu.";

  const currentSpecs = technicalSpecs[displayCategoryName];
  const breadcrumbSchema = React.useMemo(
    () =>
      categorySeo
        ? buildBreadcrumbSchema(categorySeo.h1, categorySeo.canonicalUrl)
        : null,
    [categorySeo]
  );

  useEffect(() => {
    if (!categorySeo) {
      setProducts([]);
      setLoading(false);
      setErrorStatus(null);
      setSelectedIndex(null);
      window.scrollTo(0, 0);
      return;
    }

    const activeCategory = categorySeo.categoryName;
    const controller = new AbortController();
    const cached = readGalleryCache(activeCategory);

    if (cached && retryCount === 0) {
      setProducts(cached.items);
      setNextCursor(cached.next_cursor);
      setHasMore(cached.has_more);
      setLoading(false);
      setSlowServer(false);
      setErrorStatus(null);
      setSelectedIndex(null);
      window.scrollTo(0, 0);
      return () => {
        controller.abort();
        loadMoreControllerRef.current?.abort();
      };
    }

    let slowTimer: number | undefined;

    const fetchProducts = async () => {
      try {
        setLoading(true);
        setSlowServer(false);
        setErrorStatus(null);
        setSelectedIndex(null);

        slowTimer = window.setTimeout(() => setSlowServer(true), 3500);

        const params = new URLSearchParams({
          category: activeCategory,
          limit: String(GALLERY_PAGE_SIZE),
          paginated: "true",
        });
        const response = await fetchWithRetry(
          `${API_BASE_URL}/api/products?${params.toString()}`,
          controller.signal
        );

        if (!response.ok) {
          setErrorStatus(`Unable to load gallery (Server Error ${response.status}).`);
          return;
        }

        const raw = await response.json();
        const normalized: PaginatedProductsResponse = Array.isArray(raw)
          ? { items: raw, next_cursor: null, has_more: false }
          : {
              items: raw.items ?? [],
              next_cursor: raw.next_cursor ?? null,
              has_more: Boolean(raw.has_more),
            };

        setProducts(normalized.items);
        setNextCursor(normalized.next_cursor);
        setHasMore(normalized.has_more);
        writeGalleryCache(activeCategory, normalized);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Failed to fetch products:", error);
        setErrorStatus(
          "The server took too long to respond or is unavailable. Please try again."
        );
      } finally {
        if (slowTimer !== undefined) window.clearTimeout(slowTimer);
        if (!controller.signal.aborted) {
          setLoading(false);
          setSlowServer(false);
        }
      }
    };

    fetchProducts();
    window.scrollTo(0, 0);

    return () => {
      if (slowTimer !== undefined) window.clearTimeout(slowTimer);
      controller.abort();
      loadMoreControllerRef.current?.abort();
    };
  }, [categoryName, retryCount]);

  const loadMoreProducts = async () => {
    if (!categoryName || !nextCursor || loadingMore) return;
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;

    try {
      setLoadingMore(true);
      const params = new URLSearchParams({
        category: categoryName,
        limit: String(GALLERY_PAGE_SIZE),
        cursor: nextCursor,
        paginated: "true",
      });
      const response = await fetchWithRetry(
        `${API_BASE_URL}/api/products?${params.toString()}`,
        controller.signal
      );
      if (!response.ok) return;
      const data = (await response.json()) as PaginatedProductsResponse;
      if (controller.signal.aborted) return;
      setProducts((prev) => {
        const merged = [...prev, ...(data.items ?? [])];
        writeGalleryCache(categoryName, {
          items: merged,
          next_cursor: data.next_cursor ?? null,
          has_more: Boolean(data.has_more),
        });
        return merged;
      });
      setNextCursor(data.next_cursor ?? null);
      setHasMore(Boolean(data.has_more));
    } catch (err) {
      if (!controller.signal.aborted) {
        console.error("Failed to load more products:", err);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    if (!carouselApi) return;
    const onSelect = () => {
      setSelectedIndex(carouselApi.selectedScrollSnap());
    };
    carouselApi.on("select", onSelect);
    return () => {
      carouselApi.off("select", onSelect);
    };
  }, [carouselApi]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedIndex === null) return;

      if (e.key === 'Escape') {
        setSelectedIndex(null);
        setCarouselApi(null);
      } else if (e.key === 'ArrowRight') {
        carouselApi?.scrollNext();
      } else if (e.key === 'ArrowLeft') {
        carouselApi?.scrollPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndex, carouselApi]);

  if (!categorySeo) {
    return (
      <div className="min-h-screen bg-background text-foreground py-32 px-6 md:px-10">
        <SEO
          title="Category Not Found | Poorani Engineering Works"
          description="The requested product category could not be found. Browse all stainless steel equipment categories from Poorani Engineering Works."
          robots="noindex, follow"
        />
        <div className="container mx-auto max-w-2xl text-center py-20 bg-secondary border border-border rounded-[2.5rem] shadow-sm">
          <Package className="w-16 h-16 text-muted-foreground mx-auto mb-6 opacity-50" />
          <h1 className="text-3xl md:text-5xl font-bold uppercase tracking-tight mb-4 text-foreground">
            Category Not Found
          </h1>
          <p className="text-muted-foreground font-medium mb-10 px-6">
            We couldn&apos;t find a product category matching &ldquo;{categoryName}&rdquo;. Explore our full range of stainless steel equipment below.
          </p>
          <Link
            to="/#products"
            className="inline-flex items-center gap-2 bg-foreground text-background px-8 py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-lg"
          >
            <ChevronLeft className="w-4 h-4" /> Browse All Categories
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground py-32 px-6 md:px-10">
      <SEO
        title={categorySeo.title}
        description={categorySeo.description}
        canonicalUrl={categorySeo.canonicalUrl}
        robots="index, follow"
        structuredData={breadcrumbSchema}
      />
      <div className="container mx-auto">
        <button 
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-12 uppercase text-[10px] font-black tracking-widest group"
        >
          <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Home
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between mb-20 gap-8">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-5xl md:text-8xl font-bold uppercase tracking-tighter mb-4 leading-none italic font-times text-foreground">{categorySeo.h1}</h1>
            <div className="w-32 h-2 bg-primary rounded-full" />
          </motion.div>

          <div className="relative w-full md:w-80 group">
            <div className="absolute inset-0 bg-primary/10 blur-lg group-focus-within:bg-primary/30 transition-all duration-500 rounded-full" />
            <div className="relative flex items-center bg-secondary/50 border border-border rounded-xl px-4 py-3 focus-within:border-primary/50 transition-all backdrop-blur-sm shadow-sm">
              <Search className="w-4 h-4 text-muted-foreground mr-3 group-focus-within:text-primary transition-colors" />
              <input 
                type="text" 
                placeholder="Search gallery..." 
                className="bg-transparent border-none outline-none text-foreground w-full font-bold uppercase text-[9px] tracking-widest placeholder:text-muted-foreground"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-12 max-w-4xl overflow-hidden rounded-[2.5rem] border border-border bg-secondary shadow-sm"
        >
          <div className="p-8 md:p-12">
            <h2 className="text-[10px] font-black uppercase tracking-widest text-primary mb-8">Category Overview</h2>
            <p className="text-foreground text-lg font-bold tracking-tight leading-relaxed italic">
              {commonDescription}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => openEnquiryModal(currentSpecs?.name || categoryName || "Product")}
                className="bg-foreground text-background px-6 py-3.5 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-sm inline-flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" /> Enquire Now
              </button>
              <button
                type="button"
                onClick={() =>
                  openCallbackModal(
                    categoryName ? `Callback regarding ${currentSpecs?.name || categoryName}` : ""
                  )
                }
                className="bg-background text-foreground border border-border px-6 py-3.5 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-all shadow-sm inline-flex items-center gap-2"
              >
                <PhoneCall className="w-3.5 h-3.5 text-primary" /> Request a Callback
              </button>
            </div>
          </div>
        </motion.div>

        <div className="flex items-center justify-between mb-10 border-b border-border pb-10">
           <div>
              <h2 className="text-2xl font-black uppercase tracking-tight mb-2 text-foreground">Product Gallery</h2>
              <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest italic">
                {searchQuery 
                  ? `${filteredProducts.length} Results for "${searchQuery}"`
                  : `${products.length} Items Available`
                }
              </p>
           </div>
           <div className="flex gap-4">
              <div className="w-10 h-10 rounded-full border border-border flex items-center justify-center text-primary bg-secondary shadow-sm"><Activity size={16}/></div>
           </div>
        </div>

        <AnimatePresence>
          {selectedIndex !== null && filteredProducts.length > 0 && (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-white/80 backdrop-blur-3xl"
              onClick={() => {
                setSelectedIndex(null);
                setCarouselApi(null);
              }}
            >
              <button 
                className="absolute top-4 right-4 md:top-8 md:right-8 text-black/50 hover:text-black transition-colors z-[110] p-3 md:p-4 bg-white/50 rounded-full border border-border"
                onClick={() => {
                  setSelectedIndex(null);
                  setCarouselApi(null);
                }}
              >
                <X className="w-6 h-6 md:w-8 md:h-8" />
              </button>

              <motion.div 
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-7xl w-full flex flex-col items-center justify-center gap-6 group"
              >
                <Carousel 
                  opts={{ startIndex: Math.min(selectedIndex, filteredProducts.length - 1), loop: true }}
                  setApi={setCarouselApi}
                  className="w-full relative"
                >
                  <CarouselContent>
                    {filteredProducts.map((p, i) => {
                      const isNear = shouldLoadFullSlide(
                        i,
                        selectedIndex,
                        filteredProducts.length
                      );
                      const fullSrc = p.full_url || p.image_url;
                      const previewSrc = p.gallery_url || p.thumbnail_url || p.image_url;

                      return (
                        <CarouselItem key={p.id || i} className="flex items-center justify-center">
                          {isNear ? (
                            <LightboxImage
                              src={fullSrc}
                              fallbackSrc={previewSrc}
                              alt={`${categorySeo.h1} - View ${i + 1} | Poorani Engineering`}
                              isActive={i === selectedIndex}
                            />
                          ) : (
                            <div className="w-[60vw] max-w-md h-[40vh] rounded-3xl bg-muted/40 animate-pulse" />
                          )}
                        </CarouselItem>
                      );
                    })}
                  </CarouselContent>
                  <CarouselPrevious className="absolute left-2 md:-left-8 top-1/2 -translate-y-1/2 size-12 md:size-14 border-border bg-white/50 hover:bg-white text-black/50 hover:text-black" />
                  <CarouselNext className="absolute right-2 md:-right-8 top-1/2 -translate-y-1/2 size-12 md:size-14 border-border bg-white/50 hover:bg-white text-black/50 hover:text-black" />
                </Carousel>

                {/* Thumbnail Strip */}
                <div className="flex items-center justify-center gap-3 px-4 py-4 bg-white/30 backdrop-blur-md rounded-2xl border border-border max-w-full overflow-x-auto no-scrollbar">
                  <div className="flex gap-3">
                    {filteredProducts.map((p, i) => (
                        <button
                            key={p.id || i}
                            onClick={() => {
                              setSelectedIndex(i);
                              carouselApi?.scrollTo(i);
                            }}
                            className={`relative shrink-0 w-16 h-12 md:w-20 md:h-14 rounded-lg overflow-hidden transition-all duration-300 border-2 ${
                                selectedIndex === i ? 'border-blue-500 scale-110 shadow-[0_0_20px_rgba(59,130,246,0.5)] z-10' : 'border-transparent opacity-40 hover:opacity-100'
                            }`}
                        >
                            <img
                              src={p.thumbnail_url || p.gallery_url || p.image_url}
                              alt={`${categorySeo.h1} thumbnail ${i + 1}`}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                        </button>
                    ))}
                  </div>
                </div>

                <div className="text-center flex flex-col items-center gap-3">
                   <p className="text-muted-foreground text-[10px] uppercase font-black tracking-[0.5em]">
                     Poorani Engineering Works • Image {selectedIndex + 1} of {filteredProducts.length}
                   </p>
                   <button
                     type="button"
                     onClick={() => {
                       const activeProduct = filteredProducts[selectedIndex];
                       const productLabel =
                         activeProduct?.name || currentSpecs?.name || categoryName || "Product";
                       setSelectedIndex(null);
                       setCarouselApi(null);
                       openEnquiryModal(productLabel);
                     }}
                     className="bg-foreground text-background px-6 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-md inline-flex items-center gap-2"
                   >
                     <Send className="w-3.5 h-3.5" /> Enquire About This Product
                   </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-4 h-64 mb-20">
            <div className="w-12 h-12 border-4 border-border border-t-primary rounded-full animate-spin" />
            {slowServer && (
              <p className="text-muted-foreground uppercase text-[10px] font-black tracking-widest text-center">
                Waking up server, this can take a moment on first visit...
              </p>
            )}
          </div>
        ) : errorStatus ? (
          <div className="text-center py-24 bg-secondary/50 rounded-[3rem] border border-border border-dashed mb-20">
            <Package className="w-16 h-16 text-muted-foreground mx-auto mb-6 opacity-50" />
            <p className="text-muted-foreground uppercase text-xs font-black tracking-widest italic">
              {errorStatus}
            </p>
            <button
              onClick={() => setRetryCount((c) => c + 1)}
              className="mt-8 bg-foreground text-background px-8 py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary transition-all shadow-lg"
            >
              Retry
            </button>
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="mb-20">
            <Stories>
              <StoriesContent>
                {filteredProducts.map((product, idx) => (
                  <Story 
                    key={product.id || idx} 
                    className="aspect-[4/5]" 
                    onClick={() => setSelectedIndex(idx)}
                  >
                    <StoryImage
                      alt={`${categorySeo.h1} - Model ${idx + 1} by Poorani Engineering, Salem`}
                      src={product.gallery_url || product.image_url}
                      srcSet={
                        product.card_url
                          ? `${product.card_url} 480w, ${product.gallery_url || product.image_url} 800w`
                          : undefined
                      }
                      sizes="(max-width: 768px) 220px, 340px"
                      fallbackSrc={product.gallery_url || product.image_url}
                      loading={idx < 4 ? "eager" : "lazy"}
                      decoding="async"
                    />
                    <StoryOverlay side="top" />
                    <StoryOverlay side="bottom" />
                    <StoryTitle className="truncate font-black text-[10px] uppercase tracking-[0.3em] text-white/90">
                      {categoryName} • PHOTO {idx + 1}
                    </StoryTitle>
                  </Story>
                ))}
              </StoriesContent>
            </Stories>
            {hasMore && !searchQuery && (
              <div className="flex justify-center mt-10">
                <button
                  onClick={loadMoreProducts}
                  disabled={loadingMore}
                  className="bg-foreground text-background px-8 py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary transition-all shadow-lg disabled:opacity-50"
                >
                  {loadingMore ? "Loading..." : "Load More Photos"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-32 bg-secondary/50 rounded-[3rem] border border-border border-dashed mb-20">
            <Package className="w-16 h-16 text-muted-foreground mx-auto mb-6 opacity-50" />
            <p className="text-muted-foreground uppercase text-xs font-black tracking-widest italic">
              {products.length === 0 ? "Gallery empty for this category" : `No results for "${searchQuery}"`}
            </p>
            {products.length > 0 && (
              <button 
                onClick={() => setSearchQuery("")}
                className="mt-8 bg-foreground text-background px-8 py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary transition-all shadow-lg"
              >
                Clear Search
              </button>
            )}
            {products.length === 0 && (
              <button className="mt-8 bg-foreground text-background px-8 py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary transition-all shadow-lg">
                Request Catalog
              </button>
            )}
          </div>
        )}

        {currentSpecs && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-12 max-w-4xl overflow-hidden rounded-[2.5rem] border border-border bg-secondary shadow-sm"
          >
            <div className="p-8 md:p-12">
              <h2 className="text-[10px] font-black uppercase tracking-widest text-primary mb-8">Technical Specifications</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                <div className="space-y-6">
                  {[
                    { label: "Product Name", value: currentSpecs.name },
                    { label: "Category", value: currentSpecs.category },
                    { label: "Grade", value: currentSpecs.grade },
                    { label: "Standard", value: currentSpecs.standard },
                    { label: "Size/Dimensions", value: currentSpecs.dimensions }
                  ].map((spec, i) => (
                    <div key={i} className="border-b border-border pb-4 group">
                      <span className="text-muted-foreground text-[10px] uppercase font-black tracking-widest block mb-1 group-hover:text-primary transition-colors">{spec.label}</span>
                      <span className="text-foreground text-lg font-bold tracking-tight whitespace-pre-line">{spec.value}</span>
                    </div>
                  ))}
                </div>
                
                <div className="bg-background rounded-2xl p-8 border border-border relative overflow-hidden group shadow-inner">
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-8 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary" /> Key Features
                  </h3>
                  <ul className="space-y-5">
                    {currentSpecs.features.map((feature, i) => (
                      <li key={i} className="flex items-center gap-4">
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                        </div>
                        <span className="text-foreground font-medium text-sm md:text-base">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {categorySeo.related.length > 0 && (
          <section className="mt-16 pt-12 border-t border-border">
            <h2 className="text-xl md:text-2xl font-black uppercase tracking-tight mb-6 text-foreground">
              Related Categories
            </h2>
            <div className="flex flex-wrap gap-3">
              {categorySeo.related.map((rel) => (
                <Link
                  key={rel}
                  to={`/explore/${encodeURIComponent(rel)}`}
                  className="px-5 py-3 rounded-xl bg-secondary border border-border text-xs font-black uppercase tracking-wider text-foreground hover:bg-primary hover:text-white hover:border-primary transition-all shadow-sm"
                >
                  {rel}
                </Link>
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  );
};

const Hero = () => {
  return (
    <section className="relative min-h-screen flex items-center overflow-hidden bg-background text-foreground">
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-gradient-to-tr from-background/50 via-background/10 to-transparent z-10" />
        <img
          src="/landing_page_white.webp"
          srcSet="/landing_page_white-800.webp 800w, /landing_page_white.webp 1600w"
          sizes="100vw"
          width={1600}
          height={914}
          fetchPriority="high"
          decoding="async"
          alt="Poorani Engineering stainless steel equipment manufacturing in Salem"
          className="w-full h-full object-cover opacity-80"
        />
      </div>

      <div className="container mx-auto px-6 md:px-10 relative z-20 py-32">
        <div className="max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1 }}
          >
            <p className="text-xs sm:text-sm font-black uppercase tracking-[0.3em] text-primary mt-16 md:mt-20 mb-4">
              Wholesale and Retail
            </p>
            <h1 className="text-3xl sm:text-5xl md:text-7xl font-bebas leading-[1.02] tracking-wider mb-6 md:mb-8 text-black uppercase drop-shadow-sm">
              Stainless Steel Bakery, Hotel &amp; Commercial Kitchen <span className="text-primary">Equipment Manufacturer</span>
            </h1>
            
            <p className="text-base md:text-xl text-black max-w-2xl leading-relaxed mb-6 font-medium border-l-2 border-primary/30 pl-6">
              Poorani Engineering manufactures durable stainless steel equipment in Salem, Tamil Nadu, for bakeries, hotels, hostels, educational institutions, pavilion (mandapam) and commercial kitchens. Visit our Salem location or contact us for supply across Tamil Nadu.
            </p>
            <p className="inline-block text-xs sm:text-sm font-bold uppercase tracking-widest text-foreground/80 bg-white/75 backdrop-blur-sm border border-border px-4 py-2 rounded-xl shadow-sm">
              Manufacturing in Salem, Tamil Nadu | Supplying across Tamil Nadu
            </p>
          </motion.div>
        </div>
      </div>
      
      <div className="absolute left-10 bottom-0 top-1/2 w-[1px] bg-gradient-to-b from-transparent via-zinc-800 to-transparent hidden xl:block" />
    </section>
  );
};

const CategoryModal = ({ category, onClose }: { category: any, onClose: () => void }) => {
  const { openEnquiryModal, openCallbackModal } = useCustomerRequests();
  if (!category) return null;

  return (
    <AnimatePresence>
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-background/80 backdrop-blur-xl"
        onClick={onClose}
      >
        <motion.div 
          initial={{ y: 50, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 20, opacity: 0, scale: 0.95 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-secondary border border-border w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl flex flex-col md:flex-row relative"
        >
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 z-10 w-10 h-10 bg-background/50 hover:bg-primary hover:text-white border border-border rounded-full flex items-center justify-center text-muted-foreground transition-all backdrop-blur-md shadow-sm"
          >
            <X size={20} />
          </button>

          {/* Left Side: Images */}
          <div className="w-full md:w-1/2 p-6 md:p-10 flex flex-col gap-4 border-b md:border-b-0 md:border-r border-border">
            <div className="w-full h-64 md:h-80 rounded-2xl overflow-hidden relative group shrink-0">
              <img
                src={category.img}
                alt={`${CATEGORY_SEO_MAP[category.title]?.h1 || category.title} manufactured by Poorani Engineering in Salem`}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              {/* Removed white overlay */}
            </div>
            {/* Gallery Placeholders */}
            <div className="grid grid-cols-3 gap-3">
              {[1, 2, 3].map((i) => (
               <div key={i} className="aspect-square rounded-xl bg-muted border border-border overflow-hidden flex items-center justify-center group cursor-pointer relative shadow-inner">
                  <span className="text-muted-foreground text-[10px] font-black uppercase tracking-widest z-10 px-2 text-center leading-tight">Image<br/>{i}</span>
                  <div className="absolute inset-0 bg-primary/5 group-hover:bg-primary/10 transition-colors" />
               </div>
              ))}
            </div>
          </div>

          {/* Right Side: Details */}
          <div className="w-full md:w-1/2 p-6 md:p-10 flex flex-col justify-center">
            <div className="w-16 h-16 bg-muted border border-border rounded-2xl flex items-center justify-center mb-6 shadow-sm">
               <category.icon className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-3xl md:text-5xl font-black text-foreground uppercase tracking-tight leading-none mb-6">
              {category.title}
            </h2>
            <div className="w-20 h-1 bg-primary rounded-full mb-8" />
            
            <p className="text-muted-foreground text-sm md:text-base leading-relaxed mb-8">
              Discover our premium <strong>{category.title}</strong>, precisely engineered for maximum durability, commercial hygiene, and everyday operational efficiency. All products adapt perfectly to intensive institutional usage, ensuring long-lasting performance and sleek integration into your professional environment.
            </p>
            
            <div className="space-y-4 mb-10 bg-muted/30 p-6 rounded-2xl border border-border/50">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Key Advantages</h4>
              <ul className="space-y-4">
                <li className="flex items-start gap-4 text-foreground/80">
                  <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5"><CheckCircle2 className="w-4 h-4 text-primary" /></div>
                  <span className="text-sm font-medium leading-tight">100% Commercial Grade Stainless Steel Material</span>
                </li>
                <li className="flex items-start gap-4 text-foreground/80">
                  <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5"><CheckCircle2 className="w-4 h-4 text-primary" /></div>
                  <span className="text-sm font-medium leading-tight">Precision Welded & Corrosion Resistant Finish</span>
                </li>
                <li className="flex items-start gap-4 text-foreground/80">
                  <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5"><CheckCircle2 className="w-4 h-4 text-primary" /></div>
                  <span className="text-sm font-medium leading-tight">Fully Customizable Dimensions tailored to space</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  const title = category.title;
                  onClose();
                  openEnquiryModal(title);
                }}
                className="flex-1 bg-foreground text-background py-4 px-6 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-primary hover:text-white transition-all shadow-lg"
              >
                <Send className="w-4 h-4" /> Enquire Now
              </button>
              <button
                type="button"
                onClick={() => {
                  const title = category.title;
                  onClose();
                  openCallbackModal(`Callback regarding ${title}`);
                }}
                className="flex-1 bg-background text-foreground border border-border py-4 px-6 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-foreground hover:text-background transition-all shadow-sm"
              >
                <PhoneCall className="w-4 h-4 text-primary" /> Request a Callback
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

const CategoryCard = ({ title, img, img480, width, height, altText, items, icon: Icon, onExplore }: CategoryCardProps) => {
  const { openEnquiryModal } = useCustomerRequests();
  const displayAlt = altText || `${CATEGORY_SEO_MAP[title]?.h1 || title} manufactured by Poorani Engineering in Salem`;
  return (
  <div className="relative h-full rounded-2xl border border-border p-1 md:p-1.5 transition-all group shadow-sm hover:shadow-md">
    <motion.div 
      whileHover={{ y: -5 }}
      onClick={onExplore}
      className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-background bg-metallic transition-all group-hover:bg-accent/50 cursor-pointer"
    >
      {img && (
        <div className="h-40 sm:h-52 md:h-72 lg:h-80 relative overflow-hidden rounded-t-xl transition-all duration-700 w-full shrink-0 border-b border-border">
          <img
            src={img}
            srcSet={img480 ? `${img480} 480w, ${img} 800w` : undefined}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            width={width}
            height={height}
            alt={displayAlt}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-100"
          />
          {/* Removed white overlay */}
        </div>
      )}
      <div className="flex-1 py-4 px-4 md:py-6 md:px-6 flex flex-col justify-between min-h-[100px] md:min-h-[180px]">
        <div className="flex flex-col items-center justify-center flex-1">
          <h3 className="text-sm sm:text-base md:text-xl font-black mb-3 md:mb-6 text-foreground text-center uppercase tracking-tight leading-snug group-hover:text-primary transition-colors">{title}</h3>
        </div>
        {items && items.length > 0 && (
          <ul className="space-y-3 mb-8">
            {items.map(item => (
              <li key={item} className="flex items-center gap-3 text-muted-foreground">
                <div className="w-1.5 h-1.5 rounded-full bg-border" />
                <span className="text-xs font-bold uppercase tracking-widest">{item}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2">
          <div 
            className="w-full py-2 md:py-3 rounded-lg md:rounded-xl border border-border text-muted-foreground font-black text-[9px] md:text-xs uppercase tracking-widest group-hover:bg-primary group-hover:text-white group-hover:border-primary transition-all text-center shadow-sm">
            Explore Category
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openEnquiryModal(title);
            }}
            className="w-full py-2 md:py-3 rounded-lg md:rounded-xl bg-foreground text-background font-black text-[9px] md:text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all text-center shadow-sm"
          >
            Enquire Now
          </button>
        </div>
      </div>
    </motion.div>
  </div>
  );
};

const PRODUCT_CATEGORIES = [
    { title: "Display counter", icon: Building2, img: "/Images%20of%20Cards/displaycounter_card_img.webp", img480: "/Images%20of%20Cards/displaycounter_card_img-480.webp", width: 800, height: 665 },
    { title: "Snacks counter", icon: Package, img: "/Images%20of%20Cards/Snacks%20counter_img.webp", img480: "/Images%20of%20Cards/Snacks%20counter_img-480.webp", width: 800, height: 884 },
    { title: "Dining table", icon: Users, img: "/Images%20of%20Cards/Dinning%20Table_img.webp", img480: "/Images%20of%20Cards/Dinning%20Table_img-480.webp", width: 800, height: 588 },
    { title: "Chair", icon: Building2, img: "/Images%20of%20Cards/Chair_img.webp", img480: "/Images%20of%20Cards/Chair_img-480.webp", width: 800, height: 1003 },
    { title: "Tea stall", icon: Package, img: "/Images%20of%20Cards/Teashall_card_img.webp", img480: "/Images%20of%20Cards/Teashall_card_img-480.webp", width: 800, height: 776 },
    { title: "Juice stall", icon: Users, img: "/Images%20of%20Cards/Juice%20stall_img.webp", img480: "/Images%20of%20Cards/Juice%20stall_img-480.webp", width: 800, height: 773 },
    { title: "Working table", icon: Building2, img: "/Images%20of%20Cards/Working%20stall_img.webp", img480: "/Images%20of%20Cards/Working%20stall_img-480.webp", width: 800, height: 564 },
    { title: "Hand wash Sink", icon: Package, img: "/Images%20of%20Cards/Sink_img.webp", img480: "/Images%20of%20Cards/Sink_img-480.webp", width: 800, height: 616 },
    { title: "Dosa Kal", icon: Users, img: "/Images%20of%20Cards/Dosa%20Kal_img.webp", img480: "/Images%20of%20Cards/Dosa%20Kal_img-480.webp", width: 800, height: 472 },
    { title: "Bainmarie counter", icon: Building2, img: "/Images%20of%20Cards/Bainmarie_counter_img.webp", img480: "/Images%20of%20Cards/Bainmarie_counter_img-480.webp", width: 770, height: 812 },
    { title: "Oven", icon: Package, img: "/Images%20of%20Cards/Oven_img.webp", img480: "/Images%20of%20Cards/Oven_img-480.webp", width: 800, height: 992 },
    { title: "Cake machine", icon: Users, img: "/Images%20of%20Cards/Cake%20Machine_img.webp", img480: "/Images%20of%20Cards/Cake%20Machine_img-480.webp", width: 800, height: 1028 },
    { title: "Domixer", icon: Building2, img: "/Images%20of%20Cards/Domixer_img.webp", img480: "/Images%20of%20Cards/Domixer_img-480.webp", width: 800, height: 600 },
    { title: "Triple range burner", icon: Flame, img: "/Images%20of%20Cards/Triple%20range%20burner_img.webp", img480: "/Images%20of%20Cards/Triple%20range%20burner_img-480.webp", width: 800, height: 621 },
    { title: "Hotbox", icon: Package, img: "/Images%20of%20Cards/Hotbox_img.webp", img480: "/Images%20of%20Cards/Hotbox_img-480.webp", width: 800, height: 1017 },
    { title: "Folding table", icon: Users, img: "/Images%20of%20Cards/Folding%20Table_img.webp", img480: "/Images%20of%20Cards/Folding%20Table_img-480.webp", width: 800, height: 800 },
    { title: "Shawarma machine", icon: Building2, img: "/Images%20of%20Cards/Shawarma%20machine_img.webp", img480: "/Images%20of%20Cards/Shawarma%20machine_img-480.webp", width: 800, height: 860 },
    { title: "Double range burner", icon: Package, img: "/Images%20of%20Cards/Double%20range%20burner_img.webp", img480: "/Images%20of%20Cards/Double%20range%20burner_img-480.webp", width: 800, height: 1067 },
    { title: "Single range burner", icon: Package, img: "/Images%20of%20Cards/single%20range%20burner_img.webp", img480: "/Images%20of%20Cards/single%20range%20burner_img-480.webp", width: 800, height: 1040 },
    { title: "Fastfood counter", icon: Users, img: "/Images%20of%20Cards/Fastfood%20counter_img.webp", img480: "/Images%20of%20Cards/Fastfood%20counter_img-480.webp", width: 800, height: 587 },
    { title: "Watercan stand", icon: Building2, img: "/Images%20of%20Cards/watercan%20stand_img.webp", img480: "/Images%20of%20Cards/watercan%20stand_img-480.webp", width: 800, height: 1073 },
    { title: "Design pcs", icon: Package, img: "/Images%20of%20Cards/Design%20pcs_img.webp", img480: "/Images%20of%20Cards/Design%20pcs_img-480.webp", width: 800, height: 690 },
    { title: "Standing table", icon: Users, img: "/Images%20of%20Cards/Standing%20table_img.webp", img480: "/Images%20of%20Cards/Standing%20table_img-480.webp", width: 800, height: 462 },
    { title: "Trolly", icon: Building2, img: "/Images%20of%20Cards/Trolley_img.webp", img480: "/Images%20of%20Cards/Trolley_img-480.webp", width: 673, height: 722 },
    { title: "Racks", icon: Package, img: "/Images%20of%20Cards/Rack_img.webp", img480: "/Images%20of%20Cards/Rack_img-480.webp", width: 638, height: 511 },
    { title: "Panipuri stall", icon: Users, img: "/Images%20of%20Cards/Panipuri%20stall_img.webp", img480: "/Images%20of%20Cards/Panipuri%20stall_img-480.webp", width: 800, height: 1044 },
    { title: "Roadside stall", icon: Building2, img: "/Images%20of%20Cards/Roadside%20stall_img.webp", img480: "/Images%20of%20Cards/Roadside%20stall_img-480.webp", width: 800, height: 616 },
    { title: "Lamp cage", icon: Package, img: "/Images%20of%20Cards/lamp%20cage_img.webp", img480: "/Images%20of%20Cards/lamp%20cage_img-480.webp", width: 800, height: 1041 },
    { title: "Baby cradle", icon: Users, img: "/Images%20of%20Cards/Baby%20Cradle_img.webp", img480: "/Images%20of%20Cards/Baby%20Cradle_img-480.webp", width: 800, height: 1012 },
    { title: "Appam Patra(Paniyaram Adupu)", icon: Building2, img: "/Images%20of%20Cards/Paniyaram%20Adupu_img.webp", img480: "/Images%20of%20Cards/Paniyaram%20Adupu_img-480.webp", width: 800, height: 1067 },
    { title: "Tandoori Adupu", icon: Package, img: "/Images%20of%20Cards/tandoori_img.webp", img480: "/Images%20of%20Cards/tandoori_img-480.webp", width: 800, height: 788 },
    { title: "Uruli Stove", icon: Users, img: "/Images%20of%20Cards/Uruli%20Stove_img.webp", img480: "/Images%20of%20Cards/Uruli%20Stove_img-480.webp", width: 800, height: 1067 },
    { title: "BBQ", icon: Building2, img: "/Images%20of%20Cards/BBQ_img.webp", img480: "/Images%20of%20Cards/BBQ_img-480.webp", width: 800, height: 600 },
    { title: "SS Door", icon: Package, img: "/Images%20of%20Cards/ss%20door_img.webp", img480: "/Images%20of%20Cards/ss%20door_img-480.webp", width: 681, height: 851 },
    { title: "Stool", icon: Users, img: "/Images%20of%20Cards/Stool_img.webp", img480: "/Images%20of%20Cards/Stool_img-480.webp", width: 800, height: 605 },
    { title: "school desk &bench", icon: Building2, img: "/Images%20of%20Cards/school%20desk%20%26bench_img.webp", img480: "/Images%20of%20Cards/school%20desk%20%26bench_img-480.webp", width: 800, height: 495 }
  ];

const PRODUCT_CATEGORY_NAMES = PRODUCT_CATEGORIES.map((cat) => cat.title);

const Categories = () => {
  const categoriesList = PRODUCT_CATEGORIES;

  const [selectedCategory, setSelectedCategory] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const navigate = useNavigate();

  const filteredCategories = categoriesList.filter(cat => 
    cat.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Stop body scroll when modal is open
  useEffect(() => {
    if (selectedCategory) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }
  }, [selectedCategory]);

  return (
    <section id="products" className="py-16 md:py-32 bg-secondary relative">
      <div className="container mx-auto px-4 sm:px-6 md:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 md:mb-20 gap-8">
          <div className="text-left max-w-5xl">
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-foreground mb-4 md:mb-6 uppercase tracking-tight">Our Products</h2>
            <div className="space-y-4 text-muted-foreground text-sm md:text-base font-medium leading-relaxed">
              <p>
                We offer a wide range of premium stainless steel products designed for durability, hygiene, and performance. Our products include bakery equipment, food counters, commercial kitchen solutions, dining and working tables, seating systems, storage racks, trolleys, and customized fabrication items.
              </p>
              <p>
                From tea stalls, juice counters, and fast food setups to burners, ovens, sinks, and bainmarie units, every product is crafted using high-quality materials to ensure long-lasting reliability and easy maintenance. We also manufacture utility products such as water can stands, stainless steel doors, lamp cages, and specialized items like baby cradles and appam patra.
              </p>
              <p>
                Our products are ideal for bakeries, hotels, hostels, restaurants, street vendors, educational institutions and commercial kitchens — manufactured at our Salem facility and supplied across Tamil Nadu. Customers are welcome to visit our location in Salem to discuss standard or custom requirements.
              </p>
            </div>
          </div>
          
          <div className="relative w-full md:w-96 group">
            <div className="absolute inset-0 bg-primary/20 blur-xl group-focus-within:bg-primary/40 transition-all duration-500 rounded-full" />
            <div className="relative flex items-center bg-background border border-border rounded-2xl px-5 py-4 focus-within:border-primary/50 transition-all shadow-sm">
              <Search className="w-5 h-5 text-muted-foreground mr-4 group-focus-within:text-primary transition-colors" />
              <input 
                type="text" 
                placeholder="Search for products..." 
                className="bg-transparent border-none outline-none text-foreground w-full font-bold uppercase text-[10px] tracking-widest placeholder:text-muted-foreground"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="mb-10">
          {searchQuery && (
            <p className="text-zinc-500 text-xs font-black uppercase tracking-widest italic">
              {filteredCategories.length > 0 
                ? `Found ${filteredCategories.length} products matching "${searchQuery}"`
                : `No products matching "${searchQuery}"`}
            </p>
          )}
        </div>

        {filteredCategories.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-6">
            {filteredCategories.map((cat, i) => (
              <CategoryCard 
                key={i}
                title={cat.title} 
                icon={cat.icon}
                img={cat.img}
                img480={cat.img480}
                width={cat.width}
                height={cat.height}
                onExplore={() => navigate(`/explore/${encodeURIComponent(cat.title)}`)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-24 bg-secondary rounded-[3rem] border border-border border-dashed">
            <Package className="w-16 h-16 text-foreground mx-auto mb-6 opacity-50" />
            <p className="text-muted-foreground uppercase text-xs font-black tracking-widest italic">We couldn't find any products matching your search</p>
            <button 
              onClick={() => setSearchQuery("")}
              className="mt-8 text-blue-500 uppercase text-[10px] font-black tracking-widest hover:text-blue-400 transition-colors"
            >
              Clear Search
            </button>
          </div>
        )}
      </div>

      {selectedCategory && (
        <CategoryModal 
          category={selectedCategory} 
          onClose={() => setSelectedCategory(null)} 
        />
      )}
    </section>
  );
};




const PrivacyPage = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background pt-32 pb-20">
      <SEO
        title={STATIC_PAGES_SEO.privacy.title}
        description={STATIC_PAGES_SEO.privacy.description}
        canonicalUrl={getCanonicalUrl(STATIC_PAGES_SEO.privacy.path)}
        robots="index, follow"
      />
      <div className="container mx-auto px-6 md:px-10 max-w-4xl">
        <h1 className="text-4xl md:text-6xl font-black text-foreground uppercase tracking-tighter mb-12">Privacy <span className="text-muted-foreground/40">Policy</span></h1>
        
        <div className="prose prose-zinc max-w-none space-y-12">
          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">1. Introduction</h2>
            <p className="text-muted-foreground leading-relaxed font-medium">Welcome to Poorani Engineering Works. We value your privacy and are committed to protecting your personal information. This Privacy Policy explains how we collect, use, and safeguard your data when you visit our website.</p>
          </section>

          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">2. Information We Collect</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Name, phone number, and email address</li>
              <li>Business or company details (if provided)</li>
              <li>Delivery address</li>
              <li>Any information you submit through contact forms or inquiries</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">3. How We Use Your Information</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Respond to your inquiries and provide customer support</li>
              <li>Process orders and communicate order updates</li>
              <li>Improve our products, services, and website</li>
              <li>Send important updates related to your orders or our services</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">4. Cookies and Tracking</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Our website may use cookies to enhance user experience.</li>
              <li>Cookies help us understand website traffic and improve functionality.</li>
              <li>You can choose to disable cookies through your browser settings.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">5. Data Sharing</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>We do not sell, trade, or rent your personal information.</li>
              <li>Your data may be shared with trusted third parties only for business purposes such as delivery services or payment processing.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">6. Data Security</h2>
            <p className="text-muted-foreground leading-relaxed font-medium">We take appropriate measures to protect your personal information from unauthorized access, misuse, or disclosure. However, no method of online transmission is 100% secure.</p>
          </section>

          <section>
            <h2 className="text-xl font-black text-primary uppercase tracking-widest mb-4">8. Your Rights</h2>
            <p className="text-muted-foreground leading-relaxed font-medium">You have the right to request access, correction, or deletion of your personal data. You may contact us at any time regarding your data.</p>
          </section>

          <section className="p-8 bg-secondary border border-border rounded-3xl">
            <h2 className="text-xl font-black text-foreground uppercase tracking-widest mb-6">9. Contact Us</h2>
            <div className="space-y-4 text-muted-foreground font-bold">
              <p className="flex items-center gap-3"><Mail className="w-5 h-5 text-primary" /> pooranieng01@gmail.com</p>
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-3"><Phone className="w-5 h-5 text-primary" /> +91 93845 43135</p>
                <p className="flex items-center gap-3 ml-8">+91 77088 44441</p>
              </div>
              <p className="flex items-center gap-3"><MapPin className="w-5 h-5 text-primary" /> 3/60 D, Ramanujar Temple Road, Erumapalayam, Salem - 636015</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

const TermsPage = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background pt-32 pb-20">
      <SEO
        title={STATIC_PAGES_SEO.terms.title}
        description={STATIC_PAGES_SEO.terms.description}
        canonicalUrl={getCanonicalUrl(STATIC_PAGES_SEO.terms.path)}
        robots="index, follow"
      />
      <div className="container mx-auto px-6 md:px-10 max-w-4xl">
        <h1 className="text-4xl md:text-6xl font-black text-foreground uppercase tracking-tighter mb-12">Terms & <span className="text-muted-foreground/40">Conditions</span></h1>
        
        <div className="prose prose-zinc max-w-none space-y-12">
          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">1. Introduction</h2>
            <p className="text-muted-foreground leading-relaxed font-medium">Welcome to Poorani Engineering Works. By accessing or using our website, you agree to be bound by these Terms and Conditions. If you do not agree, please do not use our website.</p>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">2. About Us</h2>
            <p className="text-muted-foreground leading-relaxed font-medium">We are a manufacturing company specializing in stainless steel and glass products for bakeries, hostels, and commercial kitchens. Our products include (but are not limited to) storage units, display counters, racks, and custom equipment.</p>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">3. Use of Website</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>You agree to use this website only for lawful purposes.</li>
              <li>You must not misuse this website or attempt unauthorized access.</li>
              <li>All content on this website is for general information only and may change without notice.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">4. Product Information</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>We strive to ensure all product details, images, and specifications are accurate.</li>
              <li>However, product images may show slight variations due to lighting, reflections (especially on stainless steel and glass surfaces), and display settings.</li>
              <li>The actual product may differ slightly from the images shown.</li>
              <li>Custom orders may also vary slightly from displayed designs.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">5. Orders and Payments</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Orders are confirmed only after approval and payment (full or partial).</li>
              <li>Prices are subject to change without prior notice.</li>
              <li>For custom manufacturing, advance payment may be required.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">6. Delivery and Shipping</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Delivery timelines are estimates and may vary depending on production and location.</li>
              <li>We are not responsible for delays caused by external factors such as logistics or natural events.</li>
              <li>Customers must inspect products upon delivery.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">7. Returns and Refunds</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Since most products are custom-made, returns may not be accepted unless there is a manufacturing defect.</li>
              <li>Any damage or defect must be reported within 2 days of delivery.</li>
              <li>Refunds, if applicable, will be processed based on company policy.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">8. Warranty</h2>
            <ul className="list-disc pl-5 text-muted-foreground space-y-2 font-medium">
              <li>Warranty (if provided) applies only to manufacturing defects.</li>
              <li>It does not cover damage caused by misuse, improper installation, or normal wear and tear.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest mb-4">9. Intellectual Property</h2>
            <p className="text-muted-foreground leading-relaxed font-medium">All content, including images, logos, and designs, are the property of Poorani Engineering Works. Unauthorized use or reproduction is strictly prohibited.</p>
          </section>

          <section className="p-8 bg-secondary border border-border rounded-3xl shadow-sm">
            <h2 className="text-xl font-black text-foreground uppercase tracking-widest mb-6">10. Contact Us</h2>
            <div className="space-y-4 text-muted-foreground font-bold">
              <p className="flex items-center gap-3"><Mail className="w-5 h-5 text-primary" /> pooranieng01@gmail.com</p>
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-3"><Phone className="w-5 h-5 text-primary" /> +91 93845 43135</p>
                <p className="flex items-center gap-3 ml-8">+91 77088 44441</p>
              </div>
              <p className="flex items-center gap-3"><MapPin className="w-5 h-5 text-primary" /> 3/60 D, Ramanujar Temple Road, Erumapalayam, Salem - 636015</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

const AboutPage = () => {
  const { openCallbackModal } = useCustomerRequests();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background pt-32 pb-20">
      <SEO
        title={STATIC_PAGES_SEO.about.title}
        description={STATIC_PAGES_SEO.about.description}
        canonicalUrl={getCanonicalUrl(STATIC_PAGES_SEO.about.path)}
        robots="index, follow"
        localBusinessSchema={LOCAL_BUSINESS_SCHEMA}
      />
      <div className="container mx-auto px-6 md:px-10 max-w-4xl">
        <h1 className="text-5xl md:text-8xl font-black text-foreground uppercase tracking-tighter leading-none mb-12 italic font-times">
          About <br /> <span className="text-muted-foreground/40">Us</span>
        </h1>
        <div className="w-32 h-2 bg-primary rounded-full mb-16" />

        <div className="space-y-20">
          <section>
            <h2 className="text-2xl font-black text-foreground uppercase tracking-widest mb-6 border-l-4 border-primary pl-6">Who We Are</h2>
            <p className="text-muted-foreground text-xl leading-relaxed font-medium">
              Welcome to Poorani Engineering Works, a trusted manufacturer of high-quality stainless steel and glass products. We specialize in designing and producing durable, hygienic, and modern equipment for bakeries, hostels, and commercial kitchens.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-black text-foreground uppercase tracking-widest mb-6 border-l-4 border-primary pl-6">What We Do</h2>
            <p className="text-muted-foreground text-lg mb-8 font-medium">At Poorani Engineering Works, we manufacture a wide range of products including:</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               {[
                 "Bakery display counters",
                 "Stainless steel racks and storage units",
                 "Kitchen equipment and workstations",
                 "Hostel and industrial utility items",
                 "Custom-designed stainless steel and glass products"
               ].map((item, i) => (
                <div key={i} className="flex items-center gap-4 p-4 bg-secondary border border-border rounded-2xl shadow-sm">
                    <CheckCircle2 size={18} className="text-primary shrink-0" />
                    <span className="text-foreground font-bold uppercase text-xs tracking-widest">{item}</span>
                 </div>
               ))}
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <section className="p-10 bg-secondary border border-border rounded-[2.5rem] shadow-sm">
              <h2 className="text-xl font-black text-foreground uppercase tracking-widest mb-6 flex items-center gap-3">
                <Flame className="w-6 h-6 text-primary" /> Our Mission
              </h2>
              <p className="text-muted-foreground leading-relaxed font-medium">
                Our mission is to deliver reliable, innovative, and cost-effective solutions that meet the needs of our customers while maintaining superior quality and craftsmanship.
              </p>
            </section>

            <section className="p-10 bg-secondary border border-border rounded-[2.5rem] shadow-sm">
              <h2 className="text-xl font-black text-foreground uppercase tracking-widest mb-6 flex items-center gap-3">
                <Activity className="w-6 h-6 text-primary" /> Our Vision
              </h2>
              <p className="text-muted-foreground leading-relaxed font-medium">
                To become a leading manufacturer in the stainless steel and glass industry by continuously improving our designs, technology, and customer satisfaction.
              </p>
            </section>
          </div>

          <section>
            <h2 className="text-2xl font-black text-foreground uppercase tracking-widest mb-8 border-l-4 border-primary pl-6">Why Choose Us</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
               {[
                 { title: "High-quality materials", desc: "Stainless steel & glass" },
                 { title: "Strong construction", desc: "Durable and long-lasting" },
                 { title: "Custom design", desc: "Tailored to your needs" },
                 { title: "Timely delivery", desc: "Manufacturing speed" },
                 { title: "Customer focused", desc: "Your satisfaction first" }
               ].map((item, i) => (
                 <div key={i} className="p-6 bg-secondary border border-border/50 rounded-2xl hover:bg-accent/50 transition-colors group text-center shadow-sm">
                    <h3 className="text-foreground font-black uppercase text-xs tracking-widest mb-2 group-hover:text-primary transition-colors">{item.title}</h3>
                    <p className="text-muted-foreground text-[10px] font-black uppercase tracking-tighter">{item.desc}</p>
                 </div>
               ))}
            </div>
          </section>

          <section className="p-12 bg-white text-black rounded-[3rem] text-center">
            <h2 className="text-3xl font-black uppercase tracking-tighter mb-4">Our Commitment</h2>
            <p className="text-sm md:text-base font-bold uppercase tracking-widest max-w-2xl mx-auto leading-relaxed">
              We are committed to providing products that combine strength, safety, and modern design. Whether it’s a small kitchen setup or large-scale industrial requirement, we ensure every product meets your expectations.
            </p>
          </section>

          <section className="p-12 bg-secondary rounded-[3rem] border border-border shadow-sm">
            <h2 className="text-2xl font-black text-foreground uppercase tracking-widest mb-10">Contact Us</h2>
            <p className="text-muted-foreground font-bold mb-8 uppercase text-xs tracking-widest italic">We would love to work with you and support your business needs.</p>
            <div className="space-y-6 text-foreground font-bold">
              <p className="flex items-center gap-4"><Mail className="w-6 h-6 text-primary" /> pooranieng01@gmail.com</p>
              <div className="flex flex-col gap-3">
                <p className="flex items-center gap-4"><Phone className="w-6 h-6 text-primary" /> +91 93845 43135</p>
                <p className="flex items-center gap-4 ml-10">+91 77088 44441</p>
              </div>
              <p className="flex items-center gap-4"><MapPin className="w-6 h-6 text-primary" /> 3/60 D, Ramanujar Temple Road, Erumapalayam, Salem - 636015</p>
            </div>
            <div className="mt-8">
              <button
                type="button"
                onClick={() => openCallbackModal()}
                className="bg-foreground text-background px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-md inline-flex items-center gap-2"
              >
                <PhoneCall className="w-4 h-4" /> Request a Callback
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};


const Inquiry = () => {
  const { openCallbackModal, openEnquiryModal } = useCustomerRequests();
  return (
    <section id="inquiry" className="py-24 bg-background border-t border-border">
      <div className="container mx-auto px-6 md:px-10 text-center">
        <h2 className="text-4xl md:text-6xl font-black text-foreground uppercase tracking-tighter mb-6">Ready to Work with Us?</h2>
        <p className="text-muted-foreground text-xl mb-12 max-w-2xl mx-auto italic font-medium">Get a custom quote for your industrial kitchen or commercial project today.</p>
        <div className="flex flex-wrap justify-center gap-4 md:gap-6">
          <a href="tel:+919384543135" className="bg-foreground text-background px-10 py-5 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-lg">Call Now</a>
          <button
            type="button"
            onClick={() => openCallbackModal()}
            className="bg-primary text-white px-10 py-5 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-foreground hover:text-background transition-all shadow-lg inline-flex items-center gap-2"
          >
            <PhoneCall className="w-4 h-4" /> Request a Callback
          </button>
          <button
            type="button"
            onClick={() => openEnquiryModal()}
            className="bg-secondary text-foreground border border-border px-10 py-5 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-foreground hover:text-background transition-all shadow-sm inline-flex items-center gap-2"
          >
            <Send className="w-4 h-4" /> Enquiry Form
          </button>
        </div>
      </div>
    </section>
  );
};

const WhatsAppButton = () => (
  <a
    href="https://wa.me/919384543135"
    target="_blank"
    rel="noopener noreferrer"
    className="fixed bottom-6 right-6 md:bottom-10 md:right-10 z-[100] bg-[#25D366] text-white p-3.5 md:p-4.5 rounded-full shadow-[0_10px_40px_rgba(37,211,102,0.4)] hover:scale-110 hover:-translate-y-2 transition-all duration-300 group"
    aria-label="Enquire on WhatsApp"
  >
    <svg 
      viewBox="0 0 24 24" 
      className="w-6 h-6 md:w-8 md:h-8"
      fill="currentColor"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
    </svg>
    <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 bg-secondary text-foreground text-[10px] font-black uppercase tracking-widest py-2.5 px-5 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap border border-border pointer-events-none shadow-2xl backdrop-blur-md">
      Chat with us
    </span>
  </a>
);

export default function App() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    // Gently wake up Render Free backend while the user browses the home page
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/health`, { signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, []);

  if (isAdminRoute) {
    return (
      <Routes>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/*" element={<AdminDashboard />} />
      </Routes>
    );
  }

  return (
    <CustomerRequestProvider
      productOptions={PRODUCT_CATEGORY_NAMES}
      autoOpenOnLoad
    >
      <div className="min-h-screen bg-background font-sans text-foreground">
        <Navbar />
        
        <Routes>
          <Route path="/" element={
            <>
              <SEO
                title={STATIC_PAGES_SEO.home.title}
                description={STATIC_PAGES_SEO.home.description}
                canonicalUrl={getCanonicalUrl(STATIC_PAGES_SEO.home.path)}
                robots="index, follow"
                localBusinessSchema={LOCAL_BUSINESS_SCHEMA}
              />
              <Hero />
              <Categories />
              <Inquiry />
            </>
          } />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/explore/:categoryName" element={<CategoryPage />} />
        </Routes>
        <Footer />
        <WhatsAppButton />
      </div>
    </CustomerRequestProvider>
  );
}

