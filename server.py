#!/usr/bin/env python3
"""
Mat Mohol BD — Full-Stack E-Commerce Backend, SQLite Database,
WordPress/WooCommerce-Style Admin REST API & Payment Gateway Engine.
Zero external dependencies (Python 3 standard library only).
"""

import base64
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "mat_mohol_bd.db"
UPLOAD_DIR = BASE_DIR / "assets" / "uploads"
PRODUCTS_IMG_DIR = BASE_DIR / "assets" / "products"
PORT = int(os.environ.get("PORT", "8765"))

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Security & Password Hashing Helpers
# ---------------------------------------------------------------------------
def hash_password(password: str, salt: str | None = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, expected_hex = stored.split("$", 1)
    except ValueError:
        return False
    computed = hash_password(password, salt).split("$", 1)[1]
    return hmac.compare_digest(computed, expected_hex)


def now_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


# ---------------------------------------------------------------------------
# Initial Seed Data (Authentic Mat Mohol BD Facebook Page Catalog)
# ---------------------------------------------------------------------------
SEED_CATEGORIES = [
    ("Premium Carpet", "Premium Carpet", "Velvet + Felt dot-coated carpets", "assets/products/clean-premium-carpet-crimson.jpg", 1),
    ("Floral Doormat", "Floral Doormat", "Botanical anti-slip mats from ৳330", "assets/products/clean-floral-doormat-royal.jpg", 2),
    ("Prayer Mat", "Prayer Mat", "80×120cm premium velvet জায়নামাজ", "assets/products/clean-prayer-mat-emerald.jpg", 3),
    ("Kitchen Mat", "Kitchen Mat", "2-piece Crystal Velvet kitchen sets", "assets/products/clean-kitchen-mat-2pc.jpg", 4),
    ("Dining Runner", "Dining Runner", "6+1 waterproof placemat & runner sets", "assets/products/clean-dining-runner-red.jpg", 5),
    ("Welcome Mat", "Welcome Mat", "Non-slip entry door mats from ৳330", "assets/products/clean-welcome-mat-tulip.jpg", 6),
    ("Lifestyle Carpet", "Lifestyle Carpet", "Royal living & bedside carpets", "assets/products/lifestyle-carpet-blue.jpg", 7),
    ("Round Table Mat Set", "Round Table Mat Set", "6 & 7-piece floral & woven sets", "assets/products/round-table-mat-floral.jpg", 8),
]

SEED_PRODUCTS = [
    {
        "id": "mm-01",
        "name": "Living Room Premium Carpet (Velvet + Felt, 80×140cm)",
        "shortName": "Velvet+Felt Premium Carpet",
        "badge": "No. 1 Best Seller",
        "tabs": ["new", "bestsellers"],
        "category": "Premium Carpet",
        "style": "Traditional",
        "color": "Red",
        "room": "Living Room",
        "washable": True,
        "rating": 4.9,
        "reviews": 184,
        "minPrice": 1250,
        "maxPrice": 3850,
        "compareAt": 1550,
        "discountLabel": "19% off",
        "thickness": "10mm Velvet + Felt",
        "weight": "1,950 gsm",
        "material": "Velvet + Felt Fabric with Anti-Slip Dot Coating (4 Royal Designs)",
        "origin": "Mat Mohol BD · Imported Collection",
        "imageUrl": "assets/products/clean-premium-carpet-crimson.jpg",
        "roomImageUrl": "assets/products/lifestyle-carpet-blue.jpg",
        "stock": 42,
        "status": "published",
        "sizes": [
            {"label": "80 × 140cm", "price": 1250},
            {"label": "120 × 170cm", "price": 2150},
            {"label": "160 × 230cm", "price": 3250},
            {"label": "200 × 290cm", "price": 3850},
        ],
    },
    {
        "id": "mm-02",
        "name": "Royal Velvet Mat & Floor Carpet Collection (80×140cm)",
        "shortName": "Royal Velvet Floor Carpet",
        "badge": "Best Seller",
        "tabs": ["bestsellers", "washable"],
        "category": "Premium Carpet",
        "style": "Vintage",
        "color": "Multi",
        "room": "Living Room",
        "washable": True,
        "rating": 4.9,
        "reviews": 146,
        "minPrice": 1290,
        "maxPrice": 3650,
        "compareAt": None,
        "discountLabel": None,
        "thickness": "10mm Soft Pile",
        "weight": "1,900 gsm",
        "material": "Premium Soft Velvet + Anti-Slip Dotted Backing",
        "origin": "Mat Mohol BD · RH Home Center",
        "imageUrl": "assets/products/clean-premium-carpet-royal-gold.jpg",
        "roomImageUrl": "assets/products/clean-premium-carpet-emerald.jpg",
        "stock": 35,
        "status": "published",
        "sizes": [
            {"label": "80 × 140cm", "price": 1290},
            {"label": "120 × 180cm", "price": 2290},
            {"label": "160 × 230cm", "price": 3650},
        ],
    },
    {
        "id": "mm-03",
        "name": "Foldable Velvet + Cloth Carpet (50×80cm — China Import)",
        "shortName": "Velvet+Cloth Carpet 50×80",
        "badge": "Special Offer",
        "tabs": ["bestsellers", "washable"],
        "category": "Premium Carpet",
        "style": "Traditional",
        "color": "Beige",
        "room": "Bedroom",
        "washable": True,
        "rating": 4.8,
        "reviews": 218,
        "minPrice": 550,
        "maxPrice": 1150,
        "compareAt": 700,
        "discountLabel": "৳550 Deal",
        "thickness": "8mm Foldable",
        "weight": "1,450 gsm",
        "material": "Imported China Velvet + Cloth · Soft, Foldable & Easy to Wash",
        "origin": "Mat Mohol BD · Direct Import",
        "imageUrl": "assets/products/clean-premium-carpet-beige-foldable.jpg",
        "roomImageUrl": "assets/products/clean-premium-carpet-crimson.jpg",
        "stock": 60,
        "status": "published",
        "sizes": [
            {"label": "50 × 80cm", "price": 550},
            {"label": "60 × 120cm", "price": 850},
            {"label": "80 × 140cm", "price": 1150},
        ],
    },
    {
        "id": "mm-04",
        "name": "4-Design Royal Premium Floor Carpet (80×140cm)",
        "shortName": "Royal 4-Design Floor Carpet",
        "badge": "New Arrival",
        "tabs": ["new"],
        "category": "Premium Carpet",
        "style": "Traditional",
        "color": "Red",
        "room": "Living Room",
        "washable": True,
        "rating": 4.9,
        "reviews": 92,
        "minPrice": 1350,
        "maxPrice": 3450,
        "compareAt": None,
        "discountLabel": None,
        "thickness": "10mm",
        "weight": "1,950 gsm",
        "material": "High-Density Velvet Pile with Non-Slip Base (4 Royal Patterns)",
        "origin": "Mat Mohol BD · RH Home Center",
        "imageUrl": "assets/products/clean-premium-carpet-emerald.jpg",
        "roomImageUrl": "assets/products/lifestyle-carpet-blue.jpg",
        "stock": 28,
        "status": "published",
        "sizes": [
            {"label": "80 × 140cm", "price": 1350},
            {"label": "120 × 170cm", "price": 2350},
            {"label": "160 × 230cm", "price": 3450},
        ],
    },
    {
        "id": "mm-05",
        "name": "Royal Floral Doormat Design Collection (6 Designs)",
        "shortName": "Royal Floral Doormat Collection",
        "badge": "New Arrival",
        "tabs": ["new", "doormats", "washable"],
        "category": "Floral Doormat",
        "style": "Vintage",
        "color": "Red",
        "room": "Hallway",
        "washable": True,
        "rating": 4.9,
        "reviews": 168,
        "minPrice": 330,
        "maxPrice": 650,
        "compareAt": 420,
        "discountLabel": "21% off",
        "thickness": "8mm Anti-Slip",
        "weight": "1,400 gsm",
        "material": "Soft Absorbent Floral Print Pile with Anti-Slip Rubber Backside",
        "origin": "Mat Mohol BD · Entryway Edit",
        "imageUrl": "assets/products/clean-floral-doormat-royal.jpg",
        "roomImageUrl": "assets/products/clean-floral-doormat-rose.jpg",
        "stock": 95,
        "status": "published",
        "sizes": [
            {"label": "40 × 60cm", "price": 330},
            {"label": "50 × 80cm", "price": 520},
            {"label": "Combo of 2 (40×60cm)", "price": 650},
        ],
    },
    {
        "id": "mm-06",
        "name": "Premium Floral Pāpash / Door Mat (40×60cm — ৳330)",
        "shortName": "Floral Pāpash Door Mat",
        "badge": "Best Seller",
        "tabs": ["bestsellers", "doormats", "washable"],
        "category": "Floral Doormat",
        "style": "Vintage",
        "color": "Pink",
        "room": "Hallway",
        "washable": True,
        "rating": 4.9,
        "reviews": 245,
        "minPrice": 330,
        "maxPrice": 950,
        "compareAt": 400,
        "discountLabel": "৳330 Only",
        "thickness": "8mm Rollable",
        "weight": "1,350 gsm",
        "material": "Soft & Highly Absorbent Micro-Surface · Non-Slip Backside · Easy Roll Storage",
        "origin": "Mat Mohol BD · Direct Import",
        "imageUrl": "assets/products/clean-floral-doormat-rose.jpg",
        "roomImageUrl": "assets/products/clean-floral-doormat-royal.jpg",
        "stock": 120,
        "status": "published",
        "sizes": [
            {"label": "40 × 60cm (Single)", "price": 330},
            {"label": "40 × 60cm (Pack of 2)", "price": 640},
            {"label": "40 × 60cm (Pack of 3)", "price": 950},
        ],
    },
    {
        "id": "mm-07",
        "name": "Deep Green Premium Velvet Prayer Mat / জায়নামাজ (80×120cm)",
        "shortName": "Deep Green Velvet Prayer Mat",
        "badge": "No. 1 Best Seller",
        "tabs": ["bestsellers", "new", "prayer", "washable"],
        "category": "Prayer Mat",
        "style": "Traditional",
        "color": "Green",
        "room": "Bedroom",
        "washable": True,
        "rating": 5.0,
        "reviews": 312,
        "minPrice": 890,
        "maxPrice": 1750,
        "compareAt": 1100,
        "discountLabel": "19% off",
        "thickness": "12mm Dense Velvet",
        "weight": "1,300 g",
        "material": "Premium Velvet Top · Non-Slip Dotted Fabric Back · Reinforced Border & Tassels",
        "origin": "Mat Mohol BD · Islamic Heritage Edit",
        "imageUrl": "assets/products/clean-prayer-mat-emerald.jpg",
        "roomImageUrl": "assets/products/clean-prayer-mat-crescent.jpg",
        "stock": 75,
        "status": "published",
        "sizes": [
            {"label": "80 × 120cm (Single)", "price": 890},
            {"label": "80 × 120cm (Couple Pack of 2)", "price": 1750},
        ],
    },
    {
        "id": "mm-08",
        "name": "Jumma Mubarak Premium Prayer Mat Collection / জায়নামাজ",
        "shortName": "Jumma Mubarak Prayer Mat",
        "badge": "New Arrival",
        "tabs": ["new", "prayer", "washable"],
        "category": "Prayer Mat",
        "style": "Traditional",
        "color": "Cream",
        "room": "Bedroom",
        "washable": True,
        "rating": 4.9,
        "reviews": 174,
        "minPrice": 850,
        "maxPrice": 1650,
        "compareAt": None,
        "discountLabel": None,
        "thickness": "11mm Plush Velvet",
        "weight": "1,250 g",
        "material": "Soft Dense Velvet Fabric · Non-Slip Back · Gift-Ready Islamic Arch Pattern",
        "origin": "Mat Mohol BD · Prayer Edit",
        "imageUrl": "assets/products/clean-prayer-mat-crescent.jpg",
        "roomImageUrl": "assets/products/clean-prayer-mat-emerald.jpg",
        "stock": 54,
        "status": "published",
        "sizes": [
            {"label": "80 × 120cm (Single)", "price": 850},
            {"label": "80 × 120cm (Gift Pair of 2)", "price": 1650},
        ],
    },
    {
        "id": "mm-09",
        "name": "2-Piece Premium Kitchen Mat Set (Crystal Velvet + Cloth)",
        "shortName": "2-Pc Crystal Velvet Kitchen Mat",
        "badge": "Best Seller",
        "tabs": ["bestsellers", "new", "washable", "runners"],
        "category": "Kitchen Mat",
        "style": "Traditional",
        "color": "Green",
        "room": "Kitchen",
        "washable": True,
        "rating": 4.9,
        "reviews": 204,
        "minPrice": 950,
        "maxPrice": 1450,
        "compareAt": 1200,
        "discountLabel": "20% off",
        "thickness": "8mm Cushioned",
        "weight": "1,600 gsm",
        "material": "Crystal Velvet + Cloth · Large 40×120cm + Small 60×40cm · Oil & Stain Resistant",
        "origin": "Mat Mohol BD · Kitchen Collection",
        "imageUrl": "assets/products/clean-kitchen-mat-2pc.jpg",
        "roomImageUrl": "assets/products/clean-kitchen-mat-2pc.jpg",
        "stock": 66,
        "status": "published",
        "sizes": [
            {"label": "2-Pc Set (40×120 + 60×40cm)", "price": 950},
            {"label": "2-Pc Deluxe Wide (50×150 + 50×80cm)", "price": 1450},
        ],
    },
    {
        "id": "mm-10",
        "name": "6+1 Dining Runner & Placemat Set (Imitation Diatomace)",
        "shortName": "6+1 Dining Runner & Placemat Set",
        "badge": "Best Seller",
        "tabs": ["bestsellers", "new", "washable", "runners"],
        "category": "Dining Runner",
        "style": "Traditional",
        "color": "Red",
        "room": "Dining",
        "washable": True,
        "rating": 4.9,
        "reviews": 189,
        "minPrice": 1290,
        "maxPrice": 1890,
        "compareAt": 1600,
        "discountLabel": "19% off",
        "thickness": "2.1mm Anti-Slip Rubber",
        "weight": "1,150 g / set",
        "material": "Imitation Diatomace · Waterproof, Stain-Resistant & Anti-Slip Rubber Backing",
        "origin": "Mat Mohol BD · Dining Decor",
        "imageUrl": "assets/products/clean-dining-runner-red.jpg",
        "roomImageUrl": "assets/products/round-table-mat-floral.jpg",
        "stock": 48,
        "status": "published",
        "sizes": [
            {"label": "6+1 Set (6× 35×45cm + 1× 35×150cm)", "price": 1290},
            {"label": "8+1 Large Set (8× 35×45cm + 1× 35×180cm)", "price": 1890},
        ],
    },
    {
        "id": "mm-11",
        "name": 'Tulip "Welcome" Anti-Slip Door Mat (40×60cm — ৳330)',
        "shortName": "Tulip Welcome Mat (৳330)",
        "badge": "৳330 Deal",
        "tabs": ["bestsellers", "doormats", "washable"],
        "category": "Welcome Mat",
        "style": "Vintage",
        "color": "Pink",
        "room": "Hallway",
        "washable": True,
        "rating": 4.9,
        "reviews": 276,
        "minPrice": 330,
        "maxPrice": 950,
        "compareAt": 420,
        "discountLabel": "21% off",
        "thickness": "8mm Soft Absorbent",
        "weight": "1,350 gsm",
        "material": "High-Absorbency Velvet Print · Non-Slip Rubber Base · Easily Rollable",
        "origin": "Mat Mohol BD · Entryway Edit",
        "imageUrl": "assets/products/clean-welcome-mat-tulip.jpg",
        "roomImageUrl": "assets/products/clean-floral-doormat-royal.jpg",
        "stock": 110,
        "status": "published",
        "sizes": [
            {"label": "40 × 60cm (Single)", "price": 330},
            {"label": "40 × 60cm (Pack of 2)", "price": 640},
            {"label": "40 × 60cm (Pack of 3)", "price": 950},
        ],
    },
    {
        "id": "mm-12",
        "name": "Textured Solid Color Entry Welcome Mat (40×60cm — 4 Colors)",
        "shortName": "Solid Textured Welcome Mat",
        "badge": "New Arrival",
        "tabs": ["new", "doormats", "washable"],
        "category": "Welcome Mat",
        "style": "Scandi",
        "color": "Brown",
        "room": "Hallway",
        "washable": True,
        "rating": 4.8,
        "reviews": 112,
        "minPrice": 380,
        "maxPrice": 740,
        "compareAt": None,
        "discountLabel": None,
        "thickness": "10mm Absorbent",
        "weight": "1,550 gsm",
        "material": "Soft Ribbed Absorbent Fiber (Amber, Brown, Taupe, Purple) · Non-Slip Grip",
        "origin": "Mat Mohol BD · RH Home Center",
        "imageUrl": "assets/products/clean-welcome-mat-solid.jpg",
        "roomImageUrl": "assets/products/clean-welcome-mat-velvet.jpg",
        "stock": 80,
        "status": "published",
        "sizes": [
            {"label": "40 × 60cm (Single)", "price": 380},
            {"label": "40 × 60cm (Pack of 2)", "price": 740},
        ],
    },
    {
        "id": "mm-13",
        "name": "Royal Velvet + Cloth Wide Welcome Mat (50×80cm)",
        "shortName": "Royal Velvet Welcome Mat 50×80",
        "badge": "Best Seller",
        "tabs": ["bestsellers", "doormats", "washable"],
        "category": "Welcome Mat",
        "style": "Traditional",
        "color": "Red",
        "room": "Hallway",
        "washable": True,
        "rating": 4.9,
        "reviews": 158,
        "minPrice": 550,
        "maxPrice": 1050,
        "compareAt": 680,
        "discountLabel": "19% off",
        "thickness": "9mm Velvet + Cloth",
        "weight": "1,650 gsm",
        "material": "Plush Velvet + Cloth Royal Border · Non-Slip Base for Main Doors",
        "origin": "Mat Mohol BD · Direct Import",
        "imageUrl": "assets/products/clean-welcome-mat-velvet.jpg",
        "roomImageUrl": "assets/products/clean-welcome-mat-solid.jpg",
        "stock": 52,
        "status": "published",
        "sizes": [
            {"label": "50 × 80cm (Single)", "price": 550},
            {"label": "50 × 80cm (Pair of 2)", "price": 1050},
        ],
    },
    {
        "id": "mm-14",
        "name": "Royal Blue Drawing Room — Lifestyle Carpet",
        "shortName": "Royal Blue Lifestyle Carpet",
        "badge": "No. 1 Best Seller",
        "tabs": ["bestsellers", "new"],
        "category": "Lifestyle Carpet",
        "style": "Traditional",
        "color": "Blue",
        "room": "Living Room",
        "washable": True,
        "rating": 5.0,
        "reviews": 229,
        "minPrice": 1650,
        "maxPrice": 4850,
        "compareAt": 2100,
        "discountLabel": "21% off",
        "thickness": "11mm Plush Velvet",
        "weight": "2,200 gsm",
        "material": "Royal Velvet Medallion Pile · Anti-Slip Dot Backing · Living & Drawing Room",
        "origin": "Mat Mohol BD · Signature Living",
        "imageUrl": "assets/products/lifestyle-carpet-blue.jpg",
        "roomImageUrl": "assets/products/clean-premium-carpet-crimson.jpg",
        "stock": 31,
        "status": "published",
        "sizes": [
            {"label": "120 × 170cm", "price": 1650},
            {"label": "160 × 230cm", "price": 2950},
            {"label": "200 × 290cm", "price": 3950},
            {"label": "240 × 330cm", "price": 4850},
        ],
    },
    {
        "id": "mm-15",
        "name": "Premium Bedside Runner — Lifestyle Carpet (50×150cm)",
        "shortName": "Velvet+Felt Bedside Runner",
        "badge": "New Arrival",
        "tabs": ["new", "runners", "washable"],
        "category": "Lifestyle Carpet",
        "style": "Vintage",
        "color": "Beige",
        "room": "Bedroom",
        "washable": True,
        "rating": 4.9,
        "reviews": 141,
        "minPrice": 950,
        "maxPrice": 1850,
        "compareAt": 1150,
        "discountLabel": "17% off",
        "thickness": "10mm Velvet + Felt",
        "weight": "1,850 gsm",
        "material": "Velvet + Felt Fabric with Anti-Slip Dot Coating for Bedrooms & Walkways",
        "origin": "Mat Mohol BD · Bedroom Edit",
        "imageUrl": "assets/products/clean-bedside-runner.jpg",
        "roomImageUrl": "assets/products/lifestyle-carpet-blue.jpg",
        "stock": 40,
        "status": "published",
        "sizes": [
            {"label": "50 × 150cm (Single Side)", "price": 950},
            {"label": "50 × 150cm (Both Sides Pair)", "price": 1850},
        ],
    },
    {
        "id": "mm-16",
        "name": "7-Piece Floral Round Table Mat Set (6 Round Mats + 1 Runner)",
        "shortName": "7-Pc Floral Round Table Mat Set",
        "badge": "Best Seller",
        "tabs": ["bestsellers", "new", "washable"],
        "category": "Round Table Mat Set",
        "style": "Vintage",
        "color": "Green",
        "room": "Dining",
        "washable": True,
        "rating": 4.9,
        "reviews": 163,
        "minPrice": 1350,
        "maxPrice": 1950,
        "compareAt": 1650,
        "discountLabel": "18% off",
        "thickness": "3mm Heat-Safe",
        "weight": "1,100 g / set",
        "material": "6 Circular Floral Patchwork Placemats + 1 Matching Center Runner · Wipe-Clean",
        "origin": "Mat Mohol BD · Dining Edit",
        "imageUrl": "assets/products/round-table-mat-floral.jpg",
        "roomImageUrl": "assets/products/clean-dining-runner-red.jpg",
        "stock": 44,
        "status": "published",
        "sizes": [
            {"label": "7-Piece Set (6 Round + 1 Runner)", "price": 1350},
            {"label": "9-Piece Set (8 Round + 1 Runner)", "price": 1950},
        ],
    },
    {
        "id": "mm-17",
        "name": "Coffee & Maple-Leaf Round Table Mat Set (6+1 Pieces)",
        "shortName": "Coffee Maple Round Table Mat Set",
        "badge": "New Arrival",
        "tabs": ["new", "washable"],
        "category": "Round Table Mat Set",
        "style": "Scandi",
        "color": "Brown",
        "room": "Dining",
        "washable": True,
        "rating": 4.9,
        "reviews": 119,
        "minPrice": 1350,
        "maxPrice": 1890,
        "compareAt": None,
        "discountLabel": None,
        "thickness": "3mm Stain-Proof",
        "weight": "1,050 g / set",
        "material": "6 Warm Maple-Leaf Round Placemats + Matching Center Table Runner",
        "origin": "Mat Mohol BD · Dining Edit",
        "imageUrl": "assets/products/clean-round-table-mat-woven.jpg",
        "roomImageUrl": "assets/products/round-table-mat-floral.jpg",
        "stock": 38,
        "status": "published",
        "sizes": [
            {"label": "7-Piece Set (6 Round + 1 Runner)", "price": 1350},
            {"label": "9-Piece Set (8 Round + 1 Runner)", "price": 1890},
        ],
    },
]

SEED_GATEWAYS = [
    {
        "id": "cod",
        "name": "Cash on Delivery (COD)",
        "badge": "COD",
        "color": "#450e22",
        "enabled": 1,
        "mode": "live",
        "description": "Pay with cash upon doorstep delivery anywhere in Bangladesh.",
        "config": {
            "merchant_note": "Inspect product in front of delivery rider before paying.",
            "dhaka_fee": 80,
            "outside_dhaka_fee": 150,
            "advance_outside_dhaka": 150,
        },
    },
    {
        "id": "bkash",
        "name": "bKash Tokenized Checkout API",
        "badge": "bKash",
        "color": "#e2136e",
        "enabled": 1,
        "mode": "sandbox",
        "description": "Official bKash PGW Tokenized Checkout (Sandbox / Live Merchant API).",
        "config": {
            "merchant_number": "01406-188995",
            "app_key": "",
            "app_secret": "",
            "username": "",
            "password": "",
            "sandbox_base_url": "https://tokenized.sandbox.bka.sh/v1.2.0-beta",
            "live_base_url": "https://tokenized.pay.bka.sh/v1.2.0-beta",
            "callback_url": "http://localhost:8765/api/payments/callback/bkash",
        },
    },
    {
        "id": "nagad",
        "name": "Nagad Checkout API",
        "badge": "Nagad",
        "color": "#f15a24",
        "enabled": 1,
        "mode": "sandbox",
        "description": "Nagad Merchant Online Payment API (Sandbox / Live).",
        "config": {
            "merchant_id": "",
            "merchant_number": "01406-188995",
            "public_key": "",
            "private_key": "",
            "sandbox_base_url": "http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs",
            "live_base_url": "https://api.mynagad.com/api/dfs",
            "callback_url": "http://localhost:8765/api/payments/callback/nagad",
        },
    },
    {
        "id": "sslcommerz",
        "name": "SSLCommerz (Cards · Mobile Banking)",
        "badge": "SSLCommerz",
        "color": "#0055a5",
        "enabled": 1,
        "mode": "sandbox",
        "description": "Accept Visa, Mastercard, Amex, Rocket, Upay & BD Banks via SSLCommerz API.",
        "config": {
            "store_id": "",
            "store_passwd": "",
            "sandbox_base_url": "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
            "live_base_url": "https://securepay.sslcommerz.com/gwprocess/v4/api.php",
            "ipn_url": "http://localhost:8765/api/payments/callback/sslcommerz",
        },
    },
    {
        "id": "stripe",
        "name": "Stripe International Cards",
        "badge": "Stripe",
        "color": "#635bff",
        "enabled": 0,
        "mode": "sandbox",
        "description": "Accept international Visa / Mastercard / Apple Pay in USD & GBP.",
        "config": {
            "publishable_key": "",
            "secret_key": "",
            "webhook_secret": "",
        },
    },
]

SEED_COUPONS = [
    ("MOHOL20", "percent", 20, 15000, 1, 12, "20% off orders ৳15,000+"),
    ("WELCOME10", "percent", 10, 1000, 1, 24, "10% off first order ৳1,000+"),
    ("DHAKAFREE", "fixed", 150, 1500, 1, 8, "৳150 instant delivery discount"),
]

SEED_SETTINGS = {
    "site_name": "Mat Mohol BD",
    "tagline": "Your Home, Our Care",
    "subtitle": "Premium Rugs & Mats",
    "address": "RH Home Center, Farmgate, Green Road, Dhaka-1205, Bangladesh",
    "address_bn": "আর এইচ হোম সেন্টার, ফার্মগেট, গ্রীন রোড, ঢাকা-১২০৫",
    "phone": "01406-188995",
    "whatsapp": "8801406188995",
    "email": "info.dkazad80@gmail.com",
    "facebook_url": "https://www.facebook.com/MatMoholBD/",
    "hours": "Always Open",
    "marquee_text": "📍 RH Home Center, Farmgate, Green Road, Dhaka-1205 | 📞 Order / WhatsApp: 01406-188995 | Doormats from ৳330 · Carpets from ৳550 · Velvet Prayer Mats | Free Dhaka Delivery on ৳5,000+",
    "green_bar_text": "Mat Mohol BD · Your Home, Our Care",
    "green_bar_highlight": "Hotline & WhatsApp: 01406-188995 · Farmgate, Green Road, Dhaka",
    "free_shipping_min": "5000",
    "dhaka_delivery_fee": "80",
    "outside_dhaka_fee": "150",
}

SEED_SAMPLE_ORDERS = [
    {
        "order_ref": "MM-2041",
        "customer_name": "Farhana Akter",
        "phone": "01712-445890",
        "email": "farhana@example.com",
        "address": "House 14, Road 6, Dhanmondi, Dhaka",
        "district": "Dhaka Metro",
        "items": [
            {"productId": "mm-01", "name": "Velvet+Felt Premium Carpet", "size": "160 × 230cm", "priceBdt": 3250, "qty": 1},
            {"productId": "mm-07", "name": "Deep Green Velvet Prayer Mat", "size": "80 × 120cm (Single)", "priceBdt": 890, "qty": 2},
        ],
        "subtotal": 5030,
        "discount": 0,
        "promo_code": "",
        "delivery_fee": 0,
        "total": 5030,
        "payment_method": "bkash",
        "payment_status": "paid",
        "transaction_id": "BKX9482710",
        "order_status": "Delivered",
        "notes": "Delivered before 4 PM — customer loved the velvet finish.",
        "days_ago": 3,
    },
    {
        "order_ref": "MM-2042",
        "customer_name": "Rafiqul Islam",
        "phone": "01819-332104",
        "email": "rafiq@example.com",
        "address": "Road 11, Block F, Banani, Dhaka",
        "district": "Dhaka Metro",
        "items": [
            {"productId": "mm-16", "name": "7-Pc Floral Round Table Mat Set", "size": "7-Piece Set (6 Round + 1 Runner)", "priceBdt": 1350, "qty": 1},
            {"productId": "mm-09", "name": "2-Pc Crystal Velvet Kitchen Mat", "size": "2-Pc Set (40×120 + 60×40cm)", "priceBdt": 950, "qty": 1},
        ],
        "subtotal": 2300,
        "discount": 230,
        "promo_code": "WELCOME10",
        "delivery_fee": 80,
        "total": 2150,
        "payment_method": "nagad",
        "payment_status": "paid",
        "transaction_id": "NGD7731902",
        "order_status": "Shipped",
        "notes": "Steadfast courier dispatched.",
        "days_ago": 2,
    },
    {
        "order_ref": "MM-2043",
        "customer_name": "Tasnim Rahman",
        "phone": "01911-889231",
        "email": "tasnim@example.com",
        "address": "Sector 7, Uttara, Dhaka",
        "district": "Dhaka Metro",
        "items": [
            {"productId": "mm-14", "name": "Royal Blue Lifestyle Carpet", "size": "200 × 290cm", "priceBdt": 3950, "qty": 1},
            {"productId": "mm-11", "name": "Tulip Welcome Mat (৳330)", "size": "40 × 60cm (Pack of 2)", "priceBdt": 640, "qty": 1},
        ],
        "subtotal": 4590,
        "discount": 0,
        "promo_code": "",
        "delivery_fee": 80,
        "total": 4670,
        "payment_method": "cod",
        "payment_status": "unpaid",
        "transaction_id": "",
        "order_status": "Processing",
        "notes": "Call 30 mins before arrival.",
        "days_ago": 1,
    },
    {
        "order_ref": "MM-2044",
        "customer_name": "Mahmudul Hasan",
        "phone": "01674-550129",
        "email": "mahmud@example.com",
        "address": "Agrabad C/A, Chattogram",
        "district": "Chattogram",
        "items": [
            {"productId": "mm-10", "name": "6+1 Dining Runner & Placemat Set", "size": "6+1 Set (6× 35×45cm + 1× 35×150cm)", "priceBdt": 1290, "qty": 2},
        ],
        "subtotal": 2580,
        "discount": 0,
        "promo_code": "",
        "delivery_fee": 150,
        "total": 2730,
        "payment_method": "sslcommerz",
        "payment_status": "paid",
        "transaction_id": "SSL8812049",
        "order_status": "Confirmed",
        "notes": "Paid via Visa card (SSLCommerz).",
        "days_ago": 0,
    },
]


# ---------------------------------------------------------------------------
# Database Initialization & Auto-Seeding
# ---------------------------------------------------------------------------
def init_db():
    conn = get_db()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL,
            email TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'administrator',
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at REAL NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            slug TEXT UNIQUE NOT NULL,
            subtitle TEXT DEFAULT '',
            image_url TEXT DEFAULT '',
            sort_order INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            short_name TEXT NOT NULL,
            badge TEXT,
            tabs_json TEXT DEFAULT '[]',
            category TEXT NOT NULL,
            style TEXT DEFAULT 'Traditional',
            color TEXT DEFAULT 'Multi',
            room TEXT DEFAULT 'Living Room',
            washable INTEGER DEFAULT 1,
            rating REAL DEFAULT 4.9,
            reviews INTEGER DEFAULT 0,
            min_price INTEGER NOT NULL,
            max_price INTEGER NOT NULL,
            compare_at INTEGER,
            discount_label TEXT,
            thickness TEXT DEFAULT '',
            weight TEXT DEFAULT '',
            material TEXT DEFAULT '',
            origin TEXT DEFAULT 'Mat Mohol BD',
            image_url TEXT NOT NULL,
            room_image_url TEXT DEFAULT '',
            sizes_json TEXT NOT NULL,
            stock INTEGER DEFAULT 50,
            status TEXT DEFAULT 'published',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_ref TEXT UNIQUE NOT NULL,
            customer_name TEXT NOT NULL,
            phone TEXT NOT NULL,
            email TEXT DEFAULT '',
            address TEXT NOT NULL,
            district TEXT NOT NULL,
            items_json TEXT NOT NULL,
            subtotal INTEGER NOT NULL,
            discount INTEGER DEFAULT 0,
            promo_code TEXT DEFAULT '',
            delivery_fee INTEGER DEFAULT 0,
            total INTEGER NOT NULL,
            payment_method TEXT NOT NULL,
            payment_status TEXT DEFAULT 'unpaid',
            transaction_id TEXT DEFAULT '',
            order_status TEXT DEFAULT 'Pending',
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS payment_gateways (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            badge TEXT NOT NULL,
            color TEXT NOT NULL,
            enabled INTEGER DEFAULT 0,
            mode TEXT DEFAULT 'sandbox',
            description TEXT DEFAULT '',
            config_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS coupons (
            code TEXT PRIMARY KEY,
            discount_type TEXT NOT NULL,
            amount INTEGER NOT NULL,
            min_order INTEGER DEFAULT 0,
            active INTEGER DEFAULT 1,
            usage_count INTEGER DEFAULT 0,
            description TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        """
    )

    # Seed default admin account
    if cur.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        cur.execute(
            "INSERT INTO users (username, display_name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ("admin", "Mat Mohol Admin", "info.dkazad80@gmail.com", "administrator", hash_password("matmohol2026"), now_iso()),
        )

    # Seed categories
    if cur.execute("SELECT COUNT(*) FROM categories").fetchone()[0] == 0:
        cur.executemany(
            "INSERT INTO categories (name, slug, subtitle, image_url, sort_order) VALUES (?, ?, ?, ?, ?)",
            SEED_CATEGORIES,
        )

    # Seed products
    if cur.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
        ts = now_iso()
        for p in SEED_PRODUCTS:
            cur.execute(
                """
                INSERT INTO products (
                    id, name, short_name, badge, tabs_json, category, style, color, room,
                    washable, rating, reviews, min_price, max_price, compare_at, discount_label,
                    thickness, weight, material, origin, image_url, room_image_url,
                    sizes_json, stock, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"], p["name"], p["shortName"], p["badge"], json.dumps(p["tabs"]),
                    p["category"], p["style"], p["color"], p["room"], 1 if p["washable"] else 0,
                    p["rating"], p["reviews"], p["minPrice"], p["maxPrice"], p["compareAt"],
                    p["discountLabel"], p["thickness"], p["weight"], p["material"], p["origin"],
                    p["imageUrl"], p["roomImageUrl"], json.dumps(p["sizes"]), p["stock"],
                    p["status"], ts, ts,
                ),
            )

    # Seed payment gateways
    if cur.execute("SELECT COUNT(*) FROM payment_gateways").fetchone()[0] == 0:
        ts = now_iso()
        for g in SEED_GATEWAYS:
            cur.execute(
                """
                INSERT INTO payment_gateways (id, name, badge, color, enabled, mode, description, config_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (g["id"], g["name"], g["badge"], g["color"], g["enabled"], g["mode"], g["description"], json.dumps(g["config"]), ts),
            )

    # Seed coupons
    if cur.execute("SELECT COUNT(*) FROM coupons").fetchone()[0] == 0:
        cur.executemany(
            "INSERT INTO coupons (code, discount_type, amount, min_order, active, usage_count, description) VALUES (?, ?, ?, ?, ?, ?, ?)",
            SEED_COUPONS,
        )

    # Seed settings
    for k, v in SEED_SETTINGS.items():
        cur.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, str(v)))

    # Seed realistic demo orders
    if cur.execute("SELECT COUNT(*) FROM orders").fetchone()[0] == 0:
        for o in SEED_SAMPLE_ORDERS:
            dt = (datetime.now() - timedelta(days=o["days_ago"])).strftime("%Y-%m-%d %H:%M:%S")
            cur.execute(
                """
                INSERT INTO orders (
                    order_ref, customer_name, phone, email, address, district, items_json,
                    subtotal, discount, promo_code, delivery_fee, total, payment_method,
                    payment_status, transaction_id, order_status, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    o["order_ref"], o["customer_name"], o["phone"], o["email"], o["address"],
                    o["district"], json.dumps(o["items"]), o["subtotal"], o["discount"],
                    o["promo_code"], o["delivery_fee"], o["total"], o["payment_method"],
                    o["payment_status"], o["transaction_id"], o["order_status"], o["notes"], dt, dt,
                ),
            )

    conn.commit()
    conn.close()


# ---------------------------------------------------------------------------
# Row Serializers
# ---------------------------------------------------------------------------
def serialize_product(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "shortName": row["short_name"],
        "badge": row["badge"],
        "tabs": json.loads(row["tabs_json"] or "[]"),
        "category": row["category"],
        "style": row["style"],
        "color": row["color"],
        "room": row["room"],
        "washable": bool(row["washable"]),
        "rating": row["rating"],
        "reviews": row["reviews"],
        "minPrice": row["min_price"],
        "maxPrice": row["max_price"],
        "compareAt": row["compare_at"],
        "discountLabel": row["discount_label"],
        "thickness": row["thickness"],
        "weight": row["weight"],
        "material": row["material"],
        "origin": row["origin"],
        "imageUrl": row["image_url"],
        "roomImageUrl": row["room_image_url"] or row["image_url"],
        "sizes": json.loads(row["sizes_json"] or "[]"),
        "stock": row["stock"],
        "status": row["status"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def serialize_order(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "orderRef": row["order_ref"],
        "customerName": row["customer_name"],
        "phone": row["phone"],
        "email": row["email"],
        "address": row["address"],
        "district": row["district"],
        "items": json.loads(row["items_json"] or "[]"),
        "subtotal": row["subtotal"],
        "discount": row["discount"],
        "promoCode": row["promo_code"],
        "deliveryFee": row["delivery_fee"],
        "total": row["total"],
        "paymentMethod": row["payment_method"],
        "paymentStatus": row["payment_status"],
        "transactionId": row["transaction_id"],
        "orderStatus": row["order_status"],
        "notes": row["notes"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def serialize_gateway(row: sqlite3.Row, include_secrets: bool = False) -> dict:
    cfg = json.loads(row["config_json"] or "{}")
    if not include_secrets:
        public_cfg = {}
        for k in ("merchant_number", "merchant_note", "dhaka_fee", "outside_dhaka_fee", "advance_outside_dhaka", "publishable_key"):
            if k in cfg:
                public_cfg[k] = cfg[k]
        cfg = public_cfg
    return {
        "id": row["id"],
        "name": row["name"],
        "badge": row["badge"],
        "color": row["color"],
        "enabled": bool(row["enabled"]),
        "mode": row["mode"],
        "description": row["description"],
        "config": cfg,
        "updatedAt": row["updated_at"],
    }


def get_all_settings(conn: sqlite3.Connection) -> dict:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    return {r["key"]: r["value"] for r in rows}


def list_media_files() -> list[dict]:
    items = []
    for folder, prefix in [(UPLOAD_DIR, "assets/uploads"), (PRODUCTS_IMG_DIR, "assets/products")]:
        if not folder.exists():
            continue
        for f in sorted(folder.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
            if f.is_file() and f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
                items.append(
                    {
                        "name": f.name,
                        "url": f"{prefix}/{f.name}",
                        "source": "uploads" if prefix.endswith("uploads") else "catalog",
                        "size": f.stat().st_size,
                        "modified": datetime.fromtimestamp(f.stat().st_mtime).strftime("%Y-%m-%d %H:%M"),
                    }
                )
    return items


# ---------------------------------------------------------------------------
# Real Payment Gateway API Integration Layer (SSLCommerz / bKash / Nagad / Stripe)
# ---------------------------------------------------------------------------
def try_live_payment_initiation(gateway_row: sqlite3.Row, order: dict, origin_url: str) -> dict:
    """
    If real merchant API credentials are configured in Admin > Payment Gateways,
    attempts live/sandbox API call to SSLCommerz or bKash. Otherwise returns a
    built-in interactive sandbox checkout payload so store owners can test end-to-end.
    """
    gid = gateway_row["id"]
    mode = gateway_row["mode"]
    cfg = json.loads(gateway_row["config_json"] or "{}")

    if gid == "cod":
        return {"flow": "cod", "status": "confirmed", "message": "Cash on Delivery confirmed."}

    # 1) SSLCommerz real API integration when store_id + store_passwd are configured
    if gid == "sslcommerz" and cfg.get("store_id") and cfg.get("store_passwd"):
        endpoint = cfg.get("live_base_url") if mode == "live" else cfg.get("sandbox_base_url")
        payload = urllib.parse.urlencode(
            {
                "store_id": cfg["store_id"],
                "store_passwd": cfg["store_passwd"],
                "total_amount": str(order["total"]),
                "currency": "BDT",
                "tran_id": order["orderRef"],
                "success_url": f"{origin_url}/api/payments/callback/sslcommerz?status=success&ref={order['orderRef']}",
                "fail_url": f"{origin_url}/api/payments/callback/sslcommerz?status=fail&ref={order['orderRef']}",
                "cancel_url": f"{origin_url}/api/payments/callback/sslcommerz?status=cancel&ref={order['orderRef']}",
                "cus_name": order["customerName"],
                "cus_email": order["email"] or "customer@matmoholbd.com",
                "cus_add1": order["address"],
                "cus_city": order["district"],
                "cus_country": "Bangladesh",
                "cus_phone": order["phone"],
                "shipping_method": "Courier",
                "product_name": ", ".join(i.get("name", "Carpet") for i in order["items"])[:200],
                "product_category": "Home Decor",
                "product_profile": "physical-goods",
            }
        ).encode("utf-8")
        try:
            req = urllib.request.Request(endpoint, data=payload, method="POST")
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if data.get("status") == "SUCCESS" and data.get("GatewayPageURL"):
                    return {
                        "flow": "redirect",
                        "gatewayUrl": data["GatewayPageURL"],
                        "sessionKey": data.get("sessionkey", ""),
                        "provider": "sslcommerz",
                    }
        except Exception as exc:
            return {
                "flow": "sandbox_modal",
                "provider": gid,
                "mode": mode,
                "merchantNumber": cfg.get("merchant_number", "01406-188995"),
                "warning": f"SSLCommerz API fallback to Sandbox UI ({exc})",
            }

    # 2) bKash Tokenized Checkout API when app_key + app_secret + username + password configured
    if gid == "bkash" and all(cfg.get(k) for k in ("app_key", "app_secret", "username", "password")):
        base_url = cfg.get("live_base_url") if mode == "live" else cfg.get("sandbox_base_url")
        try:
            grant_req = urllib.request.Request(
                f"{base_url.rstrip('/')}/tokenized/checkout/token/grant",
                data=json.dumps({"app_key": cfg["app_key"], "app_secret": cfg["app_secret"]}).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "username": cfg["username"],
                    "password": cfg["password"],
                },
                method="POST",
            )
            with urllib.request.urlopen(grant_req, timeout=12) as resp:
                token_data = json.loads(resp.read().decode("utf-8"))
                id_token = token_data.get("id_token")
                if id_token:
                    create_req = urllib.request.Request(
                        f"{base_url.rstrip('/')}/tokenized/checkout/create",
                        data=json.dumps(
                            {
                                "mode": "0011",
                                "payerReference": order["phone"],
                                "callbackURL": f"{origin_url}/api/payments/callback/bkash?ref={order['orderRef']}",
                                "amount": str(order["total"]),
                                "currency": "BDT",
                                "intent": "sale",
                                "merchantInvoiceNumber": order["orderRef"],
                            }
                        ).encode("utf-8"),
                        headers={
                            "Content-Type": "application/json",
                            "Accept": "application/json",
                            "Authorization": id_token,
                            "X-APP-Key": cfg["app_key"],
                        },
                        method="POST",
                    )
                    with urllib.request.urlopen(create_req, timeout=12) as cresp:
                        cdata = json.loads(cresp.read().decode("utf-8"))
                        if cdata.get("bkashURL"):
                            return {
                                "flow": "redirect",
                                "gatewayUrl": cdata["bkashURL"],
                                "paymentID": cdata.get("paymentID", ""),
                                "provider": "bkash",
                            }
        except Exception as exc:
            return {
                "flow": "sandbox_modal",
                "provider": gid,
                "mode": mode,
                "merchantNumber": cfg.get("merchant_number", "01406-188995"),
                "warning": f"bKash API fallback to Sandbox UI ({exc})",
            }

    # Default built-in interactive Sandbox / Manual Merchant Checkout Modal
    return {
        "flow": "sandbox_modal",
        "provider": gid,
        "providerName": gateway_row["name"],
        "mode": mode,
        "merchantNumber": cfg.get("merchant_number", "01406-188995"),
        "configuredLiveKeys": bool(
            cfg.get("app_key") or cfg.get("store_id") or cfg.get("merchant_id") or cfg.get("secret_key")
        ),
    }


# ---------------------------------------------------------------------------
# HTTP Request Handler
# ---------------------------------------------------------------------------
class MatMoholHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, format, *args):
        # Compact server logs
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {format % args}")

    def send_json(self, data: dict | list, status: int = 200):
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def get_auth_user(self, conn: sqlite3.Connection) -> sqlite3.Row | None:
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return None
        token = auth[7:].strip()
        if not token:
            return None
        row = conn.execute(
            """
            SELECT u.* FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, time.time()),
        ).fetchone()
        return row

    def require_admin(self, conn: sqlite3.Connection) -> sqlite3.Row | None:
        user = self.get_auth_user(conn)
        if not user:
            self.send_json({"error": "Unauthorized. Please log in to Mat Mohol Admin."}, 401)
            return None
        return user

    # ---------- Routing ----------
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        # Clean WordPress-style /admin & /wp-admin routes
        if path in ("/admin", "/admin/", "/wp-admin", "/wp-admin/"):
            self.path = "/admin.html"
            return super().do_GET()

        # Clean storefront SPA page routes (/category/..., /product/..., /shop)
        if path == "/shop" or path.startswith("/shop/") or path.startswith("/category/") or path.startswith("/product/"):
            self.path = "/index.html"
            return super().do_GET()

        if path.startswith("/api/"):
            return self.handle_api_get(path, qs)

        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/"):
            return self.handle_api_post(parsed.path)
        self.send_json({"error": "Not found"}, 404)

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/"):
            return self.handle_api_put(parsed.path)
        self.send_json({"error": "Not found"}, 404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/"):
            return self.handle_api_delete(parsed.path)
        self.send_json({"error": "Not found"}, 404)

    # ---------- GET API Handlers ----------
    def handle_api_get(self, path: str, qs: dict):
        conn = get_db()
        try:
            # Public Storefront Bootstrap
            if path == "/api/storefront":
                settings = get_all_settings(conn)
                cats = [
                    {
                        "id": r["id"],
                        "name": r["name"],
                        "slug": r["slug"],
                        "subtitle": r["subtitle"],
                        "imageUrl": r["image_url"],
                        "sortOrder": r["sort_order"],
                    }
                    for r in conn.execute("SELECT * FROM categories ORDER BY sort_order ASC, id ASC").fetchall()
                ]
                prods = [
                    serialize_product(r)
                    for r in conn.execute("SELECT * FROM products WHERE status = 'published' ORDER BY created_at DESC, id ASC").fetchall()
                ]
                gateways = [
                    serialize_gateway(r, include_secrets=False)
                    for r in conn.execute("SELECT * FROM payment_gateways WHERE enabled = 1 ORDER BY id ASC").fetchall()
                ]
                coupons = [
                    {"code": r["code"], "type": r["discount_type"], "amount": r["amount"], "minOrder": r["min_order"], "description": r["description"]}
                    for r in conn.execute("SELECT * FROM coupons WHERE active = 1").fetchall()
                ]
                return self.send_json({"settings": settings, "categories": cats, "products": prods, "paymentGateways": gateways, "coupons": coupons})

            # Public Order Tracking
            if path == "/api/orders/track":
                query = (qs.get("q", [""])[0] or qs.get("ref", [""])[0]).strip()
                if not query:
                    return self.send_json({"error": "Provide order reference or phone number."}, 400)
                rows = conn.execute(
                    "SELECT * FROM orders WHERE UPPER(order_ref) = UPPER(?) OR REPLACE(phone, '-', '') LIKE ? ORDER BY id DESC LIMIT 5",
                    (query, f"%{query.replace('-', '')}%"),
                ).fetchall()
                return self.send_json({"orders": [serialize_order(r) for r in rows]})

            # Payment Gateway Callback Redirect (SSLCommerz / bKash)
            if path.startswith("/api/payments/callback/"):
                ref = (qs.get("ref", [""])[0] or "").strip()
                status_param = (qs.get("status", ["success"])[0] or "success").lower()
                if ref and status_param == "success":
                    conn.execute(
                        "UPDATE orders SET payment_status = 'paid', order_status = 'Confirmed', updated_at = ? WHERE order_ref = ?",
                        (now_iso(), ref),
                    )
                    conn.commit()
                self.send_response(302)
                self.send_header("Location", f"/?order_paid={urllib.parse.quote(ref)}&status={status_param}")
                self.end_headers()
                return

            # Admin Auth Check
            if path == "/api/admin/me":
                user = self.require_admin(conn)
                if not user:
                    return
                return self.send_json(
                    {
                        "user": {
                            "id": user["id"],
                            "username": user["username"],
                            "displayName": user["display_name"],
                            "email": user["email"],
                            "role": user["role"],
                        }
                    }
                )

            # Admin Dashboard KPIs & Charts
            if path == "/api/admin/dashboard":
                if not self.require_admin(conn):
                    return
                orders = [serialize_order(r) for r in conn.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()]
                products = [serialize_product(r) for r in conn.execute("SELECT * FROM products").fetchall()]
                total_revenue = sum(o["total"] for o in orders if o["orderStatus"] != "Cancelled")
                paid_revenue = sum(o["total"] for o in orders if o["paymentStatus"] == "paid")
                pending_orders = sum(1 for o in orders if o["orderStatus"] in ("Pending", "Processing"))
                low_stock = [p for p in products if p["stock"] <= 15]
                unique_customers = len({o["phone"] for o in orders})

                # 7-day sales breakdown
                daily = {}
                for i in range(6, -1, -1):
                    d = (datetime.now() - timedelta(days=i)).strftime("%Y-%m-%d")
                    daily[d] = {"date": d, "revenue": 0, "orders": 0}
                for o in orders:
                    day = (o["createdAt"] or "")[:10]
                    if day in daily and o["orderStatus"] != "Cancelled":
                        daily[day]["revenue"] += o["total"]
                        daily[day]["orders"] += 1

                # Category distribution
                cat_counts = {}
                for p in products:
                    cat_counts[p["category"]] = cat_counts.get(p["category"], 0) + 1

                return self.send_json(
                    {
                        "kpis": {
                            "totalRevenue": total_revenue,
                            "paidRevenue": paid_revenue,
                            "totalOrders": len(orders),
                            "pendingOrders": pending_orders,
                            "totalProducts": len(products),
                            "lowStockCount": len(low_stock),
                            "totalCustomers": unique_customers,
                        },
                        "dailySales": list(daily.values()),
                        "categoryCounts": cat_counts,
                        "recentOrders": orders[:8],
                        "lowStockProducts": low_stock[:5],
                    }
                )

            if path == "/api/admin/products":
                if not self.require_admin(conn):
                    return
                rows = conn.execute("SELECT * FROM products ORDER BY updated_at DESC, id ASC").fetchall()
                return self.send_json({"products": [serialize_product(r) for r in rows]})

            if path == "/api/admin/categories":
                if not self.require_admin(conn):
                    return
                rows = conn.execute("SELECT * FROM categories ORDER BY sort_order ASC, id ASC").fetchall()
                prods = conn.execute("SELECT category, COUNT(*) as cnt FROM products GROUP BY category").fetchall()
                cnt_map = {r["category"]: r["cnt"] for r in prods}
                return self.send_json(
                    {
                        "categories": [
                            {
                                "id": r["id"],
                                "name": r["name"],
                                "slug": r["slug"],
                                "subtitle": r["subtitle"],
                                "imageUrl": r["image_url"],
                                "sortOrder": r["sort_order"],
                                "productCount": cnt_map.get(r["name"], 0),
                            }
                            for r in rows
                        ]
                    }
                )

            if path == "/api/admin/orders":
                if not self.require_admin(conn):
                    return
                rows = conn.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
                return self.send_json({"orders": [serialize_order(r) for r in rows]})

            if path == "/api/admin/payments":
                if not self.require_admin(conn):
                    return
                rows = conn.execute("SELECT * FROM payment_gateways ORDER BY id ASC").fetchall()
                return self.send_json({"gateways": [serialize_gateway(r, include_secrets=True) for r in rows]})

            if path == "/api/admin/coupons":
                if not self.require_admin(conn):
                    return
                rows = conn.execute("SELECT * FROM coupons ORDER BY code ASC").fetchall()
                return self.send_json(
                    {
                        "coupons": [
                            {
                                "code": r["code"],
                                "discountType": r["discount_type"],
                                "amount": r["amount"],
                                "minOrder": r["min_order"],
                                "active": bool(r["active"]),
                                "usageCount": r["usage_count"],
                                "description": r["description"],
                            }
                            for r in rows
                        ]
                    }
                )

            if path == "/api/admin/customers":
                if not self.require_admin(conn):
                    return
                rows = conn.execute("SELECT * FROM orders ORDER BY id DESC").fetchall()
                cust_map = {}
                for r in rows:
                    key = r["phone"].strip()
                    if key not in cust_map:
                        cust_map[key] = {
                            "name": r["customer_name"],
                            "phone": r["phone"],
                            "email": r["email"],
                            "address": r["address"],
                            "district": r["district"],
                            "orderCount": 0,
                            "totalSpent": 0,
                            "lastOrder": r["created_at"],
                        }
                    cust_map[key]["orderCount"] += 1
                    if r["order_status"] != "Cancelled":
                        cust_map[key]["totalSpent"] += r["total"]
                return self.send_json({"customers": list(cust_map.values())})

            if path == "/api/admin/media":
                if not self.require_admin(conn):
                    return
                return self.send_json({"media": list_media_files()})

            if path == "/api/admin/settings":
                if not self.require_admin(conn):
                    return
                return self.send_json({"settings": get_all_settings(conn)})

            return self.send_json({"error": "Endpoint not found"}, 404)
        finally:
            conn.close()

    # ---------- POST API Handlers ----------
    def handle_api_post(self, path: str):
        body = self.read_json_body()
        conn = get_db()
        try:
            # Admin Login
            if path == "/api/admin/login":
                username = (body.get("username") or "").strip()
                password = body.get("password") or ""
                user = conn.execute("SELECT * FROM users WHERE username = ? OR email = ?", (username, username)).fetchone()
                if not user or not verify_password(password, user["password_hash"]):
                    return self.send_json({"error": "Invalid username or password."}, 401)
                token = secrets.token_urlsafe(32)
                expires = time.time() + 7 * 86400
                conn.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", (token, user["id"], expires))
                conn.commit()
                return self.send_json(
                    {
                        "token": token,
                        "user": {
                            "id": user["id"],
                            "username": user["username"],
                            "displayName": user["display_name"],
                            "email": user["email"],
                            "role": user["role"],
                        },
                    }
                )

            if path == "/api/admin/logout":
                auth = self.headers.get("Authorization", "")
                if auth.startswith("Bearer "):
                    conn.execute("DELETE FROM sessions WHERE token = ?", (auth[7:].strip(),))
                    conn.commit()
                return self.send_json({"ok": True})

            # Public Coupon Validation
            if path == "/api/coupons/validate":
                code = (body.get("code") or "").strip().upper()
                subtotal = int(body.get("subtotal") or 0)
                c = conn.execute("SELECT * FROM coupons WHERE UPPER(code) = ? AND active = 1", (code,)).fetchone()
                if not c:
                    return self.send_json({"valid": False, "error": "Invalid or expired coupon code."}, 400)
                if subtotal < c["min_order"]:
                    return self.send_json(
                        {"valid": False, "error": f"Minimum order of ৳{c['min_order']:,} required for {c['code']}."}, 400
                    )
                disc = round(subtotal * (c["amount"] / 100.0)) if c["discount_type"] == "percent" else min(subtotal, c["amount"])
                return self.send_json(
                    {
                        "valid": True,
                        "code": c["code"],
                        "discountType": c["discount_type"],
                        "amount": c["amount"],
                        "discount": disc,
                        "description": c["description"],
                    }
                )

            # Public Order Creation + Payment Initiation
            if path == "/api/orders":
                name = (body.get("customerName") or "").strip()
                phone = (body.get("phone") or "").strip()
                address = (body.get("address") or "").strip()
                district = (body.get("district") or "Dhaka Metro").strip()
                email = (body.get("email") or "").strip()
                items = body.get("items") or []
                payment_method = (body.get("paymentMethod") or "cod").strip().lower()
                promo_code = (body.get("promoCode") or "").strip().upper()
                notes = (body.get("notes") or "").strip()

                if not name or not phone or not address or not items:
                    return self.send_json({"error": "Name, phone, address, and at least one item are required."}, 400)

                settings = get_all_settings(conn)
                subtotal = sum(int(i.get("priceBdt", 0)) * int(i.get("qty", 1)) for i in items)

                discount = 0
                if promo_code:
                    c = conn.execute("SELECT * FROM coupons WHERE UPPER(code) = ? AND active = 1", (promo_code,)).fetchone()
                    if c and subtotal >= c["min_order"]:
                        discount = round(subtotal * (c["amount"] / 100.0)) if c["discount_type"] == "percent" else min(subtotal, c["amount"])
                        conn.execute("UPDATE coupons SET usage_count = usage_count + 1 WHERE code = ?", (c["code"],))
                    else:
                        promo_code = ""

                free_min = int(settings.get("free_shipping_min", "5000"))
                is_dhaka = "dhaka" in district.lower()
                if is_dhaka and subtotal >= free_min:
                    delivery_fee = 0
                else:
                    delivery_fee = int(settings.get("dhaka_delivery_fee", "80")) if is_dhaka else int(settings.get("outside_dhaka_fee", "150"))

                total = max(0, subtotal - discount + delivery_fee)
                order_ref = f"MM-{secrets.randbelow(8999) + 1000}"
                ts = now_iso()

                gw = conn.execute("SELECT * FROM payment_gateways WHERE id = ?", (payment_method,)).fetchone()
                if not gw:
                    gw = conn.execute("SELECT * FROM payment_gateways WHERE id = 'cod'").fetchone()
                    payment_method = "cod"

                order_status = "Confirmed" if payment_method == "cod" else "Pending"
                conn.execute(
                    """
                    INSERT INTO orders (
                        order_ref, customer_name, phone, email, address, district, items_json,
                        subtotal, discount, promo_code, delivery_fee, total, payment_method,
                        payment_status, transaction_id, order_status, notes, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', '', ?, ?, ?, ?)
                    """,
                    (
                        order_ref, name, phone, email, address, district, json.dumps(items),
                        subtotal, discount, promo_code, delivery_fee, total, payment_method,
                        order_status, notes, ts, ts,
                    ),
                )

                # Deduct product stock safely
                for it in items:
                    pid = it.get("productId")
                    qty = max(1, int(it.get("qty", 1)))
                    if pid:
                        conn.execute("UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?", (qty, pid))

                conn.commit()
                row = conn.execute("SELECT * FROM orders WHERE order_ref = ?", (order_ref,)).fetchone()
                order_obj = serialize_order(row)
                host = self.headers.get("Host", f"localhost:{PORT}")
                payment_init = try_live_payment_initiation(gw, order_obj, f"http://{host}")
                return self.send_json({"order": order_obj, "payment": payment_init}, 201)

            # Public Payment Confirmation (Sandbox / Manual TrxID verification)
            if path == "/api/payments/confirm":
                order_ref = (body.get("orderRef") or "").strip()
                trx_id = (body.get("transactionId") or "").strip()
                payer = (body.get("payerNumber") or "").strip()
                if not order_ref:
                    return self.send_json({"error": "Missing orderRef."}, 400)
                row = conn.execute("SELECT * FROM orders WHERE order_ref = ?", (order_ref,)).fetchone()
                if not row:
                    return self.send_json({"error": "Order not found."}, 404)
                if not trx_id:
                    prefix = row["payment_method"][:3].upper()
                    trx_id = f"{prefix}{secrets.randbelow(8999999) + 1000000}"
                note_add = f" | Paid via {row['payment_method'].upper()} ({payer})" if payer else ""
                new_notes = (row["notes"] or "") + note_add
                conn.execute(
                    """
                    UPDATE orders
                    SET payment_status = 'paid', order_status = 'Confirmed', transaction_id = ?, notes = ?, updated_at = ?
                    WHERE order_ref = ?
                    """,
                    (trx_id, new_notes.strip(" |"), now_iso(), order_ref),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM orders WHERE order_ref = ?", (order_ref,)).fetchone()
                return self.send_json({"ok": True, "order": serialize_order(updated)})

            # ---------- Protected Admin POST Routes ----------
            if path == "/api/admin/products":
                if not self.require_admin(conn):
                    return
                pid = (body.get("id") or f"mm-{secrets.token_hex(3)}").strip()
                sizes = body.get("sizes") or [{"label": "Standard", "price": int(body.get("minPrice") or 500)}]
                prices = [int(s.get("price", 0)) for s in sizes if int(s.get("price", 0)) > 0] or [int(body.get("minPrice") or 500)]
                ts = now_iso()
                conn.execute(
                    """
                    INSERT INTO products (
                        id, name, short_name, badge, tabs_json, category, style, color, room,
                        washable, rating, reviews, min_price, max_price, compare_at, discount_label,
                        thickness, weight, material, origin, image_url, room_image_url,
                        sizes_json, stock, status, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        pid,
                        body.get("name", "Untitled Product").strip(),
                        (body.get("shortName") or body.get("name") or "Product").strip(),
                        body.get("badge") or None,
                        json.dumps(body.get("tabs") or ["new"]),
                        body.get("category", "Premium Carpet"),
                        body.get("style", "Traditional"),
                        body.get("color", "Multi"),
                        body.get("room", "Living Room"),
                        1 if body.get("washable", True) else 0,
                        float(body.get("rating", 4.9)),
                        int(body.get("reviews", 12)),
                        min(prices),
                        max(prices),
                        int(body["compareAt"]) if body.get("compareAt") else None,
                        body.get("discountLabel") or None,
                        body.get("thickness", "10mm"),
                        body.get("weight", "1,500 gsm"),
                        body.get("material", "Premium Velvet + Anti-Slip Base"),
                        body.get("origin", "Mat Mohol BD"),
                        body.get("imageUrl", "assets/products/clean-premium-carpet-crimson.jpg"),
                        body.get("roomImageUrl") or body.get("imageUrl", "assets/products/lifestyle-carpet-blue.jpg"),
                        json.dumps(sizes),
                        int(body.get("stock", 50)),
                        body.get("status", "published"),
                        ts,
                        ts,
                    ),
                )
                conn.commit()
                row = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
                return self.send_json({"product": serialize_product(row)}, 201)

            if path == "/api/admin/categories":
                if not self.require_admin(conn):
                    return
                name = (body.get("name") or "").strip()
                if not name:
                    return self.send_json({"error": "Category name is required."}, 400)
                slug = (body.get("slug") or name).strip()
                subtitle = (body.get("subtitle") or "").strip()
                image_url = (body.get("imageUrl") or "assets/products/clean-premium-carpet-crimson.jpg").strip()
                max_order = conn.execute("SELECT COALESCE(MAX(sort_order), 0) FROM categories").fetchone()[0]
                conn.execute(
                    "INSERT INTO categories (name, slug, subtitle, image_url, sort_order) VALUES (?, ?, ?, ?, ?)",
                    (name, slug, subtitle, image_url, max_order + 1),
                )
                conn.commit()
                return self.send_json({"ok": True, "name": name}, 201)

            if path == "/api/admin/coupons":
                if not self.require_admin(conn):
                    return
                code = (body.get("code") or "").strip().upper()
                if not code:
                    return self.send_json({"error": "Coupon code is required."}, 400)
                conn.execute(
                    """
                    INSERT OR REPLACE INTO coupons (code, discount_type, amount, min_order, active, usage_count, description)
                    VALUES (?, ?, ?, ?, ?, COALESCE((SELECT usage_count FROM coupons WHERE code = ?), 0), ?)
                    """,
                    (
                        code,
                        body.get("discountType", "percent"),
                        int(body.get("amount", 10)),
                        int(body.get("minOrder", 0)),
                        1 if body.get("active", True) else 0,
                        code,
                        body.get("description", ""),
                    ),
                )
                conn.commit()
                return self.send_json({"ok": True, "code": code}, 201)

            if path == "/api/admin/media/upload":
                if not self.require_admin(conn):
                    return
                filename = (body.get("filename") or f"upload-{int(time.time())}.jpg").strip()
                data_url = body.get("dataUrl") or ""
                if "," in data_url:
                    header, b64_data = data_url.split(",", 1)
                else:
                    b64_data = data_url
                safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", filename)
                if not re.search(r"\.(jpg|jpeg|png|webp|gif)$", safe_name, re.I):
                    safe_name += ".jpg"
                unique_name = f"{int(time.time())}_{safe_name}"
                raw = base64.b64decode(b64_data)
                if len(raw) > 8 * 1024 * 1024:
                    return self.send_json({"error": "File too large (max 8MB)."}, 400)
                out_path = UPLOAD_DIR / unique_name
                out_path.write_bytes(raw)
                return self.send_json({"ok": True, "url": f"assets/uploads/{unique_name}", "name": unique_name}, 201)

            if path == "/api/admin/payments/test":
                if not self.require_admin(conn):
                    return
                gid = (body.get("id") or "").strip()
                gw = conn.execute("SELECT * FROM payment_gateways WHERE id = ?", (gid,)).fetchone()
                if not gw:
                    return self.send_json({"error": "Gateway not found."}, 404)
                cfg = json.loads(gw["config_json"] or "{}")
                mode = gw["mode"]
                if gid == "cod":
                    return self.send_json({"ok": True, "message": "Cash on Delivery is active and ready."})
                if gid == "bkash":
                    missing = [k for k in ("app_key", "app_secret", "username", "password") if not cfg.get(k)]
                    if missing:
                        return self.send_json(
                            {
                                "ok": True,
                                "sandboxReady": True,
                                "message": f"Sandbox Simulator Ready. Add {', '.join(missing)} to connect directly to live/sandbox bKash PGW API.",
                            }
                        )
                    return self.send_json({"ok": True, "message": f"bKash ({mode.upper()}) credentials present & endpoint configured."})
                if gid == "sslcommerz":
                    if not cfg.get("store_id") or not cfg.get("store_passwd"):
                        return self.send_json(
                            {"ok": True, "sandboxReady": True, "message": "Sandbox Simulator Ready. Enter Store ID & Store Password for live SSLCommerz checkout."}
                        )
                    return self.send_json({"ok": True, "message": f"SSLCommerz ({mode.upper()}) Store ID '{cfg['store_id']}' ready."})
                if gid == "nagad":
                    if not cfg.get("merchant_id") or not cfg.get("private_key"):
                        return self.send_json(
                            {"ok": True, "sandboxReady": True, "message": "Sandbox Simulator Ready. Enter Merchant ID & RSA Keys for direct Nagad API."}
                        )
                    return self.send_json({"ok": True, "message": f"Nagad ({mode.upper()}) Merchant '{cfg['merchant_id']}' configured."})
                if gid == "stripe":
                    if not cfg.get("publishable_key") or not cfg.get("secret_key"):
                        return self.send_json(
                            {"ok": True, "sandboxReady": True, "message": "Sandbox Simulator Ready. Enter Publishable & Secret Keys (pk_/sk_) for live Stripe."}
                        )
                    return self.send_json({"ok": True, "message": f"Stripe ({mode.upper()}) keys configured."})
                return self.send_json({"ok": True, "message": "Gateway configuration verified."})

            if path == "/api/admin/password":
                user = self.require_admin(conn)
                if not user:
                    return
                current = body.get("currentPassword") or ""
                new_pw = body.get("newPassword") or ""
                if not verify_password(current, user["password_hash"]):
                    return self.send_json({"error": "Current password is incorrect."}, 400)
                if len(new_pw) < 6:
                    return self.send_json({"error": "New password must be at least 6 characters."}, 400)
                conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(new_pw), user["id"]))
                conn.commit()
                return self.send_json({"ok": True, "message": "Admin password updated successfully."})

            return self.send_json({"error": "Endpoint not found"}, 404)
        finally:
            conn.close()

    # ---------- PUT API Handlers ----------
    def handle_api_put(self, path: str):
        body = self.read_json_body()
        conn = get_db()
        try:
            if not self.require_admin(conn):
                return

            if path.startswith("/api/admin/products/"):
                pid = urllib.parse.unquote(path.split("/api/admin/products/", 1)[1])
                existing = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
                if not existing:
                    return self.send_json({"error": "Product not found."}, 404)
                sizes = body.get("sizes") or json.loads(existing["sizes_json"])
                prices = [int(s.get("price", 0)) for s in sizes if int(s.get("price", 0)) > 0] or [existing["min_price"]]
                conn.execute(
                    """
                    UPDATE products SET
                        name = ?, short_name = ?, badge = ?, tabs_json = ?, category = ?, style = ?,
                        color = ?, room = ?, washable = ?, min_price = ?, max_price = ?,
                        compare_at = ?, discount_label = ?, thickness = ?, weight = ?, material = ?,
                        origin = ?, image_url = ?, room_image_url = ?, sizes_json = ?, stock = ?,
                        status = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        body.get("name", existing["name"]),
                        body.get("shortName", existing["short_name"]),
                        body.get("badge") if "badge" in body else existing["badge"],
                        json.dumps(body["tabs"]) if "tabs" in body else existing["tabs_json"],
                        body.get("category", existing["category"]),
                        body.get("style", existing["style"]),
                        body.get("color", existing["color"]),
                        body.get("room", existing["room"]),
                        1 if body.get("washable", bool(existing["washable"])) else 0,
                        min(prices),
                        max(prices),
                        int(body["compareAt"]) if body.get("compareAt") else None,
                        body.get("discountLabel") if "discountLabel" in body else existing["discount_label"],
                        body.get("thickness", existing["thickness"]),
                        body.get("weight", existing["weight"]),
                        body.get("material", existing["material"]),
                        body.get("origin", existing["origin"]),
                        body.get("imageUrl", existing["image_url"]),
                        body.get("roomImageUrl", existing["room_image_url"]),
                        json.dumps(sizes),
                        int(body.get("stock", existing["stock"])),
                        body.get("status", existing["status"]),
                        now_iso(),
                        pid,
                    ),
                )
                conn.commit()
                row = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
                return self.send_json({"product": serialize_product(row)})

            if path.startswith("/api/admin/categories/"):
                cid = int(path.split("/api/admin/categories/", 1)[1])
                existing = conn.execute("SELECT * FROM categories WHERE id = ?", (cid,)).fetchone()
                if not existing:
                    return self.send_json({"error": "Category not found."}, 404)
                new_name = (body.get("name") or existing["name"]).strip()
                conn.execute(
                    "UPDATE categories SET name = ?, slug = ?, subtitle = ?, image_url = ? WHERE id = ?",
                    (new_name, new_name, body.get("subtitle", existing["subtitle"]), body.get("imageUrl", existing["image_url"]), cid),
                )
                if new_name != existing["name"]:
                    conn.execute("UPDATE products SET category = ? WHERE category = ?", (new_name, existing["name"]))
                conn.commit()
                return self.send_json({"ok": True})

            if path.startswith("/api/admin/orders/"):
                oid = path.split("/api/admin/orders/", 1)[1]
                row = conn.execute("SELECT * FROM orders WHERE order_ref = ? OR CAST(id AS TEXT) = ?", (oid, oid)).fetchone()
                if not row:
                    return self.send_json({"error": "Order not found."}, 404)
                conn.execute(
                    """
                    UPDATE orders
                    SET order_status = ?, payment_status = ?, transaction_id = ?, notes = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        body.get("orderStatus", row["order_status"]),
                        body.get("paymentStatus", row["payment_status"]),
                        body.get("transactionId", row["transaction_id"]),
                        body.get("notes", row["notes"]),
                        now_iso(),
                        row["id"],
                    ),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM orders WHERE id = ?", (row["id"],)).fetchone()
                return self.send_json({"order": serialize_order(updated)})

            if path.startswith("/api/admin/payments/"):
                gid = path.split("/api/admin/payments/", 1)[1]
                existing = conn.execute("SELECT * FROM payment_gateways WHERE id = ?", (gid,)).fetchone()
                if not existing:
                    return self.send_json({"error": "Payment gateway not found."}, 404)
                old_cfg = json.loads(existing["config_json"] or "{}")
                new_cfg = {**old_cfg, **(body.get("config") or {})}
                conn.execute(
                    """
                    UPDATE payment_gateways
                    SET enabled = ?, mode = ?, description = ?, config_json = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        1 if body.get("enabled", bool(existing["enabled"])) else 0,
                        body.get("mode", existing["mode"]),
                        body.get("description", existing["description"]),
                        json.dumps(new_cfg),
                        now_iso(),
                        gid,
                    ),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM payment_gateways WHERE id = ?", (gid,)).fetchone()
                return self.send_json({"gateway": serialize_gateway(updated, include_secrets=True)})

            if path == "/api/admin/settings":
                for k, v in body.items():
                    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (str(k), str(v)))
                conn.commit()
                return self.send_json({"settings": get_all_settings(conn)})

            return self.send_json({"error": "Endpoint not found"}, 404)
        finally:
            conn.close()

    # ---------- DELETE API Handlers ----------
    def handle_api_delete(self, path: str):
        conn = get_db()
        try:
            if not self.require_admin(conn):
                return

            if path.startswith("/api/admin/products/"):
                pid = urllib.parse.unquote(path.split("/api/admin/products/", 1)[1])
                conn.execute("DELETE FROM products WHERE id = ?", (pid,))
                conn.commit()
                return self.send_json({"ok": True})

            if path.startswith("/api/admin/categories/"):
                cid = int(path.split("/api/admin/categories/", 1)[1])
                conn.execute("DELETE FROM categories WHERE id = ?", (cid,))
                conn.commit()
                return self.send_json({"ok": True})

            if path.startswith("/api/admin/orders/"):
                oid = path.split("/api/admin/orders/", 1)[1]
                conn.execute("DELETE FROM orders WHERE order_ref = ? OR CAST(id AS TEXT) = ?", (oid, oid))
                conn.commit()
                return self.send_json({"ok": True})

            if path.startswith("/api/admin/coupons/"):
                code = urllib.parse.unquote(path.split("/api/admin/coupons/", 1)[1]).upper()
                conn.execute("DELETE FROM coupons WHERE UPPER(code) = ?", (code,))
                conn.commit()
                return self.send_json({"ok": True})

            if path.startswith("/api/admin/media/"):
                fname = os.path.basename(urllib.parse.unquote(path.split("/api/admin/media/", 1)[1]))
                target = UPLOAD_DIR / fname
                if target.exists() and target.is_file():
                    target.unlink()
                    return self.send_json({"ok": True})
                return self.send_json({"error": "Only uploaded media files can be deleted."}, 400)

            return self.send_json({"error": "Endpoint not found"}, 404)
        finally:
            conn.close()


if __name__ == "__main__":
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), MatMoholHandler)
    print(f"Mat Mohol BD Full-Stack Server running at http://localhost:{PORT}/")
    print(f"WordPress-style Admin Panel at http://localhost:{PORT}/admin  (admin / matmohol2026)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
