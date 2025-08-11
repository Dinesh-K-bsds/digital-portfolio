import requests
import sys
import json
from datetime import datetime

class CrowdCareAPITester:
    def __init__(self, base_url="https://162b471b-c66c-4b62-8b50-f721996a431d.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0

    def run_test(self, name, method, endpoint, expected_status, data=None, params=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}" if endpoint else f"{self.api_url}/"
        headers = {'Content-Type': 'application/json'}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    if isinstance(response_data, dict) and len(response_data) <= 3:
                        print(f"   Response: {response_data}")
                    elif isinstance(response_data, list):
                        print(f"   Response: Found {len(response_data)} items")
                        if len(response_data) > 0:
                            print(f"   Sample item: {response_data[0] if len(str(response_data[0])) < 200 else 'Large object'}")
                except:
                    print(f"   Response: {response.text[:200]}...")
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                print(f"   Response: {response.text[:200]}...")

            return success, response.json() if response.text else {}

        except requests.exceptions.Timeout:
            print(f"❌ Failed - Request timeout")
            return False, {}
        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test the root API endpoint"""
        return self.run_test("Root API Endpoint", "GET", "", 200)

    def test_init_demo_data(self):
        """Test initializing demo data"""
        return self.run_test("Initialize Demo Data", "POST", "init-demo-data", 200)

    def test_get_all_emergency_services(self):
        """Test getting all emergency services"""
        return self.run_test("Get All Emergency Services", "GET", "emergency-services", 200)

    def test_get_emergency_services_by_category(self):
        """Test filtering emergency services by category"""
        categories = ["hospital", "police", "fire_station", "pharmacy"]
        results = []
        
        for category in categories:
            success, response = self.run_test(
                f"Get {category.title()} Services", 
                "GET", 
                "emergency-services", 
                200, 
                params={"category": category}
            )
            results.append(success)
            
        return all(results)

    def test_get_nearby_services(self):
        """Test getting nearby emergency services"""
        # Using San Francisco coordinates (where demo data is located)
        params = {
            "lat": 37.7749,
            "lng": -122.4194,
            "radius": 25.0
        }
        return self.run_test("Get Nearby Services", "GET", "emergency-services/nearby", 200, params=params)

    def test_get_nearby_services_with_category(self):
        """Test getting nearby services filtered by category"""
        params = {
            "lat": 37.7749,
            "lng": -122.4194,
            "radius": 25.0,
            "category": "hospital"
        }
        return self.run_test("Get Nearby Hospitals", "GET", "emergency-services/nearby", 200, params=params)

    def test_create_emergency_service(self):
        """Test creating a new emergency service"""
        test_service = {
            "name": f"Test Emergency Service {datetime.now().strftime('%H%M%S')}",
            "category": "hospital",
            "address": "123 Test Street, Test City",
            "phone": "+1-555-TEST",
            "latitude": 37.7849,
            "longitude": -122.4094,
            "is_24_hours": True
        }
        
        success, response = self.run_test("Create Emergency Service", "POST", "emergency-services", 200, data=test_service)
        
        if success and 'id' in response:
            print(f"   Created service with ID: {response['id']}")
            return True, response['id']
        return False, None

    def test_get_route(self):
        """Test getting route directions"""
        route_data = {
            "start_lat": 37.7749,
            "start_lng": -122.4194,
            "end_lat": 37.7849,
            "end_lng": -122.4094
        }
        
        success, response = self.run_test("Get Route Directions", "POST", "route", 200, data=route_data)
        
        if success:
            if response.get('success'):
                print(f"   Route calculated successfully")
                if 'distance' in response:
                    print(f"   Distance: {response['distance']} meters")
                if 'duration' in response:
                    print(f"   Duration: {response['duration']} seconds")
            else:
                print(f"   Route calculation failed: {response.get('error', 'Unknown error')}")
                
        return success

def main():
    print("🚀 Starting CrowdCare API Tests")
    print("=" * 50)
    
    tester = CrowdCareAPITester()
    
    # Test sequence
    tests = [
        ("Root Endpoint", tester.test_root_endpoint),
        ("Initialize Demo Data", tester.test_init_demo_data),
        ("Get All Emergency Services", tester.test_get_all_emergency_services),
        ("Get Services by Category", tester.test_get_emergency_services_by_category),
        ("Get Nearby Services", tester.test_get_nearby_services),
        ("Get Nearby Services with Category", tester.test_get_nearby_services_with_category),
        ("Get Route Directions", tester.test_get_route),
        ("Create Emergency Service", lambda: tester.test_create_emergency_service()[0])
    ]
    
    print(f"\n📋 Running {len(tests)} test suites...")
    
    for test_name, test_func in tests:
        print(f"\n{'='*20} {test_name} {'='*20}")
        try:
            test_func()
        except Exception as e:
            print(f"❌ Test suite failed with exception: {str(e)}")
    
    # Print final results
    print(f"\n{'='*50}")
    print(f"📊 FINAL RESULTS")
    print(f"{'='*50}")
    print(f"Tests passed: {tester.tests_passed}/{tester.tests_run}")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())