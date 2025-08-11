from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime
import httpx
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Define Models
class EmergencyService(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str  # hospital, police, fire_station, pharmacy
    address: str
    phone: Optional[str] = None
    latitude: float
    longitude: float
    is_24_hours: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)

class EmergencyServiceCreate(BaseModel):
    name: str
    category: str
    address: str
    phone: Optional[str] = None
    latitude: float
    longitude: float
    is_24_hours: bool = False

class RouteRequest(BaseModel):
    start_lat: float
    start_lng: float
    end_lat: float
    end_lng: float

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "CrowdCare - Your Safety Navigation App"}

@api_router.post("/emergency-services", response_model=EmergencyService)
async def create_emergency_service(service: EmergencyServiceCreate):
    service_dict = service.dict()
    service_obj = EmergencyService(**service_dict)
    await db.emergency_services.insert_one(service_obj.dict())
    return service_obj

@api_router.get("/emergency-services", response_model=List[EmergencyService])
async def get_emergency_services(category: Optional[str] = None):
    query = {}
    if category:
        query["category"] = category
    
    services = await db.emergency_services.find(query).to_list(100)
    return [EmergencyService(**service) for service in services]

@api_router.get("/emergency-services/nearby")
async def get_nearby_services(lat: float, lng: float, radius: float = 10.0, category: Optional[str] = None):
    """Get emergency services within a certain radius (km) from a location"""
    # Simple distance calculation - for a real app, you'd use proper geo queries
    query = {}
    if category:
        query["category"] = category
    
    services = await db.emergency_services.find(query).to_list(100)
    
    nearby_services = []
    for service in services:
        # Convert to EmergencyService model to handle serialization properly
        service_obj = EmergencyService(**service)
        
        # Calculate approximate distance using Haversine formula (simplified)
        lat_diff = abs(service_obj.latitude - lat)
        lng_diff = abs(service_obj.longitude - lng)
        
        # Rough approximation: 1 degree ≈ 111 km
        distance = ((lat_diff ** 2) + (lng_diff ** 2)) ** 0.5 * 111
        
        if distance <= radius:
            service_dict = service_obj.dict()
            service_dict['distance'] = round(distance, 2)
            nearby_services.append(service_dict)
    
    # Sort by distance
    nearby_services.sort(key=lambda x: x['distance'])
    return nearby_services

@api_router.post("/route")
async def get_route(route_request: RouteRequest):
    """Get route directions using OpenRouteService API"""
    try:
        # Using OpenRouteService free API (no key required for basic usage)
        url = "https://api.openrouteservice.org/v2/directions/driving-car"
        
        # Construct the request
        coordinates = [
            [route_request.start_lng, route_request.start_lat],
            [route_request.end_lng, route_request.end_lat]
        ]
        
        params = {
            "start": f"{route_request.start_lng},{route_request.start_lat}",
            "end": f"{route_request.end_lng},{route_request.end_lat}"
        }
        
        # Try with a simple GET request first (for basic directions)
        simple_url = f"https://router.project-osrm.org/route/v1/driving/{route_request.start_lng},{route_request.start_lat};{route_request.end_lng},{route_request.end_lat}"
        
        async with httpx.AsyncClient() as client:
            response = await client.get(f"{simple_url}?overview=full&geometries=geojson&steps=true")
            
            if response.status_code == 200:
                data = response.json()
                return {
                    "success": True,
                    "route": data,
                    "distance": data["routes"][0]["distance"] if data.get("routes") else 0,
                    "duration": data["routes"][0]["duration"] if data.get("routes") else 0
                }
            else:
                return {
                    "success": False,
                    "error": "Could not calculate route",
                    "fallback": True
                }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "fallback": True
        }

@api_router.post("/init-demo-data")
async def initialize_demo_data():
    """Initialize some demo emergency services data"""
    # Check if we already have data
    existing_count = await db.emergency_services.count_documents({})
    if existing_count > 0:
        return {"message": "Demo data already exists", "count": existing_count}
    
    demo_services = [
        {
            "name": "City General Hospital",
            "category": "hospital",
            "address": "123 Health St, Downtown",
            "phone": "+1-555-0101",
            "latitude": 37.7749,
            "longitude": -122.4194,
            "is_24_hours": True
        },
        {
            "name": "Downtown Police Station",
            "category": "police",
            "address": "456 Safety Ave, Downtown",
            "phone": "+1-555-0102",
            "latitude": 37.7849,
            "longitude": -122.4094,
            "is_24_hours": True
        },
        {
            "name": "Fire Station 1",
            "category": "fire_station",
            "address": "789 Rescue Blvd, Downtown",
            "phone": "+1-555-0103",
            "latitude": 37.7649,
            "longitude": -122.4294,
            "is_24_hours": True
        },
        {
            "name": "24/7 Pharmacy",
            "category": "pharmacy",
            "address": "321 Medicine Way, Downtown",
            "phone": "+1-555-0104",
            "latitude": 37.7549,
            "longitude": -122.4394,
            "is_24_hours": True
        },
        {
            "name": "St. Mary's Medical Center",
            "category": "hospital",
            "address": "654 Care Street, Uptown",
            "phone": "+1-555-0105",
            "latitude": 37.7949,
            "longitude": -122.3994,
            "is_24_hours": True
        }
    ]
    
    services_to_insert = []
    for service_data in demo_services:
        service_obj = EmergencyService(**service_data)
        services_to_insert.append(service_obj.dict())
    
    await db.emergency_services.insert_many(services_to_insert)
    
    return {"message": "Demo data initialized successfully", "count": len(demo_services)}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()