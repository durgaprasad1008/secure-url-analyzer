import requests

def test_detect():
    url = "http://127.0.0.1:5000/api/detect"
    payload = {"url": "http://paypal-update.com@scam.org"}
    try:
        response = requests.post(url, json=payload, timeout=10)
        print("Status Code:", response.status_code)
        print("Response JSON:", response.json())
    except Exception as e:
        print("Testing failed:", str(e))

if __name__ == "__main__":
    test_detect()
