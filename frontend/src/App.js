import { useEffect, useState } from "react";
import "./App.css";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from 'react-leaflet';
import axios from "axios";
import { MapPin, Navigation, Phone, Clock, Search, Route } from "lucide-react";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./components/ui/select";
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default markers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Custom icons for different emergency services
const createCustomIcon = (category, isSelected = false) => {
  const color = isSelected ? '#ef4444' : getCategoryColor(category);
  return L.divIcon({
    className: 'custom-div-icon',
    html: `<div style="background-color: ${color}; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">
      <span style="color: white; font-size: 12px; font-weight: bold;">${getCategoryIcon(category)}</span>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30]
  });
};

const getCategoryColor = (category) => {
  const colors = {
    hospital: '#dc2626',
    police: '#2563eb',
    fire_station: '#ea580c',
    pharmacy: '#16a34a'
  };
  return colors[category] || '#6b7280';
};

const getCategoryIcon = (category) => {
  const icons = {
    hospital: '🏥',
    police: '👮',
    fire_station: '🚒',
    pharmacy: '💊'
  };
  return icons[category] || '📍';
};

const getCategoryLabel = (category) => {
  const labels = {
    hospital: 'Hospital',
    police: 'Police Station',
    fire_station: 'Fire Station',
    pharmacy: 'Pharmacy'
  };
  return labels[category] || category;
};

function LocationMarker({ userLocation, setUserLocation }) {
  useMapEvents({
    locationfound(e) {
      setUserLocation([e.latlng.lat, e.latlng.lng]);
    },
  });

  return userLocation ? (
    <Marker 
      position={userLocation}
      icon={L.divIcon({
        className: 'user-location-icon',
        html: '<div style="background-color: #3b82f6; width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      })}
    >
      <Popup>
        <div className="text-center">
          <strong>Your Location</strong>
        </div>
      </Popup>
    </Marker>
  ) : null;
}

function RouteDisplay({ route, map }) {
  useEffect(() => {
    if (!route || !map) return;

    // Clear existing route layers
    map.eachLayer((layer) => {
      if (layer.options && layer.options.className === 'route-line') {
        map.removeLayer(layer);
      }
    });

    // Add new route
    if (route.routes && route.routes[0] && route.routes[0].geometry) {
      const coordinates = route.routes[0].geometry.coordinates.map(coord => [coord[1], coord[0]]);
      
      const routeLine = L.polyline(coordinates, {
        color: '#ef4444',
        weight: 4,
        opacity: 0.8,
        className: 'route-line'
      }).addTo(map);

      // Fit map to show the route
      map.fitBounds(routeLine.getBounds(), { padding: [20, 20] });
    }
  }, [route, map]);

  return null;
}

function MapController({ userLocation, selectedService, route }) {
  const map = useMap();
  
  useEffect(() => {
    if (userLocation) {
      map.setView(userLocation, 13);
    }
  }, [userLocation, map]);

  return <RouteDisplay route={route} map={map} />;
}

function App() {
  const [userLocation, setUserLocation] = useState(null);
  const [emergencyServices, setEmergencyServices] = useState([]);
  const [filteredServices, setFilteredServices] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedService, setSelectedService] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);

  // Get user's current location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = [position.coords.latitude, position.coords.longitude];
          setUserLocation(location);
          fetchNearbyServices(position.coords.latitude, position.coords.longitude);
        },
        (error) => {
          console.error("Error getting location:", error);
          // Fallback to San Francisco coordinates
          const fallbackLocation = [37.7749, -122.4194];
          setUserLocation(fallbackLocation);
          fetchNearbyServices(fallbackLocation[0], fallbackLocation[1]);
        }
      );
    }
  }, []);

  // Initialize demo data
  useEffect(() => {
    initializeDemoData();
  }, []);

  const initializeDemoData = async () => {
    try {
      await axios.post(`${API}/init-demo-data`);
    } catch (error) {
      console.error("Error initializing demo data:", error);
    }
  };

  const fetchNearbyServices = async (lat, lng) => {
    try {
      setLoading(true);
      const response = await axios.get(`${API}/emergency-services/nearby`, {
        params: { lat, lng, radius: 25 }
      });
      setEmergencyServices(response.data);
      setFilteredServices(response.data);
    } catch (error) {
      console.error("Error fetching emergency services:", error);
      // Fallback: fetch all services
      fetchAllServices();
    } finally {
      setLoading(false);
    }
  };

  const fetchAllServices = async () => {
    try {
      const response = await axios.get(`${API}/emergency-services`);
      setEmergencyServices(response.data);
      setFilteredServices(response.data);
    } catch (error) {
      console.error("Error fetching emergency services:", error);
    }
  };

  const handleCategoryFilter = (category) => {
    setSelectedCategory(category);
    if (category === 'all') {
      setFilteredServices(emergencyServices);
    } else {
      setFilteredServices(emergencyServices.filter(service => service.category === category));
    }
  };

  const handleSearch = (term) => {
    setSearchTerm(term);
    const filtered = emergencyServices.filter(service =>
      service.name.toLowerCase().includes(term.toLowerCase()) ||
      service.address.toLowerCase().includes(term.toLowerCase())
    );
    setFilteredServices(selectedCategory === 'all' ? filtered : filtered.filter(s => s.category === selectedCategory));
  };

  const getDirections = async (service) => {
    if (!userLocation) {
      alert("Location not available. Please allow location access.");
      return;
    }

    setRouteLoading(true);
    setSelectedService(service);

    try {
      const response = await axios.post(`${API}/route`, {
        start_lat: userLocation[0],
        start_lng: userLocation[1],
        end_lat: service.latitude,
        end_lng: service.longitude
      });

      if (response.data.success) {
        setRoute(response.data.route);
      } else {
        alert("Could not calculate route. Please try again.");
      }
    } catch (error) {
      console.error("Error getting directions:", error);
      alert("Error getting directions. Please try again.");
    } finally {
      setRouteLoading(false);
    }
  };

  const clearRoute = () => {
    setRoute(null);
    setSelectedService(null);
  };

  if (!userLocation) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
        <Card className="w-96">
          <CardContent className="flex flex-col items-center p-6">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
            <h2 className="text-xl font-semibold mb-2">Getting Your Location</h2>
            <p className="text-gray-600 text-center">
              Please allow location access to find nearby emergency services
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-red-600 rounded-full p-2">
                <MapPin className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">CrowdCare</h1>
                <p className="text-sm text-gray-600">Emergency Navigation</p>
              </div>
            </div>
            {route && (
              <Button onClick={clearRoute} variant="outline" size="sm">
                Clear Route
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-col lg:flex-row h-[calc(100vh-80px)]">
        {/* Sidebar */}
        <div className="w-full lg:w-96 bg-white border-r overflow-y-auto">
          <div className="p-4">
            {/* Search */}
            <div className="relative mb-4">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search emergency services..."
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Category Filter */}
            <div className="mb-4">
              <Select value={selectedCategory} onValueChange={handleCategoryFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Filter by category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Services</SelectItem>
                  <SelectItem value="hospital">Hospitals</SelectItem>
                  <SelectItem value="police">Police Stations</SelectItem>
                  <SelectItem value="fire_station">Fire Stations</SelectItem>
                  <SelectItem value="pharmacy">Pharmacies</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Services List */}
            <div className="space-y-3">
              {loading ? (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : (
                filteredServices.map((service) => (
                  <Card 
                    key={service.id} 
                    className={`cursor-pointer transition-all hover:shadow-md ${
                      selectedService?.id === service.id ? 'ring-2 ring-red-500' : ''
                    }`}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <h3 className="font-semibold text-gray-900">{service.name}</h3>
                          <Badge variant="secondary" className="text-xs mt-1">
                            {getCategoryLabel(service.category)}
                          </Badge>
                        </div>
                        {service.is_24_hours && (
                          <Badge variant="outline" className="text-xs">
                            <Clock className="h-3 w-3 mr-1" />
                            24/7
                          </Badge>
                        )}
                      </div>
                      
                      <p className="text-sm text-gray-600 mb-2">{service.address}</p>
                      
                      {service.phone && (
                        <div className="flex items-center text-sm text-gray-600 mb-3">
                          <Phone className="h-3 w-3 mr-1" />
                          {service.phone}
                        </div>
                      )}
                      
                      {service.distance && (
                        <p className="text-sm text-blue-600 mb-3">
                          {service.distance} km away
                        </p>
                      )}

                      <Button 
                        onClick={() => getDirections(service)}
                        disabled={routeLoading}
                        className="w-full"
                        size="sm"
                      >
                        {routeLoading && selectedService?.id === service.id ? (
                          <>
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                            Getting Directions...
                          </>
                        ) : (
                          <>
                            <Navigation className="h-4 w-4 mr-2" />
                            Get Directions
                          </>
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Map */}
        <div className="flex-1 relative">
          <MapContainer
            center={userLocation}
            zoom={13}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            
            <LocationMarker userLocation={userLocation} setUserLocation={setUserLocation} />
            <MapController userLocation={userLocation} selectedService={selectedService} route={route} />

            {filteredServices.map((service) => (
              <Marker
                key={service.id}
                position={[service.latitude, service.longitude]}
                icon={createCustomIcon(service.category, selectedService?.id === service.id)}
              >
                <Popup>
                  <div className="p-2">
                    <h3 className="font-semibold">{service.name}</h3>
                    <p className="text-sm text-gray-600 mb-1">{service.address}</p>
                    {service.phone && (
                      <p className="text-sm text-gray-600 mb-2">📞 {service.phone}</p>
                    )}
                    <Button 
                      onClick={() => getDirections(service)}
                      size="sm"
                      className="w-full"
                    >
                      Get Directions
                    </Button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Route Info */}
          {route && route.routes && route.routes[0] && (
            <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg p-4 max-w-sm">
              <h3 className="font-semibold mb-2">Route to {selectedService?.name}</h3>
              <div className="text-sm space-y-1">
                <p><strong>Distance:</strong> {(route.routes[0].distance / 1000).toFixed(1)} km</p>
                <p><strong>Duration:</strong> {Math.round(route.routes[0].duration / 60)} minutes</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;