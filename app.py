from flask import Flask, render_template, request, jsonify
import sqlite3
import re
import socket
import ssl
import whois
from datetime import datetime
from urllib.parse import urlparse

app = Flask(__name__)
DB_PATH = 'database.db'

# Helper function to connect to DB
def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# Phishing Detection Functions
def check_https(url):
    return url.startswith('https://')

def check_suspicious_symbols(url):
    reasons = []
    if '@' in url:
        reasons.append("URL contains '@' symbol, which is often used in phishing to hide the true destination.")
    if url.count('-') > 3:
        reasons.append("URL contains multiple hyphens, typical of suspicious domains.")
    
    domain = urlparse(url).netloc
    if domain.count('.') > 3:
        reasons.append("Domain contains excessive subdomains (multiple dots).")
    return reasons

def check_ip_address(url):
    domain = urlparse(url).netloc
    # Regex to check if domain is just an IP address
    ip_pattern = re.compile(r'^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$')
    if ip_pattern.match(domain.split(':')[0]):
        return True
    return False

def check_domain_age(url):
    try:
        domain = urlparse(url).netloc.split(':')[0]
        if not domain:
            return 50, "Could not extract domain."
        
        w = whois.whois(domain)
        creation_date = w.creation_date
        
        if isinstance(creation_date, list):
            creation_date = creation_date[0]
            
        if creation_date:
            age_days = (datetime.now() - creation_date).days
            if age_days < 180:
                return 30, f"Domain is relatively new (created {age_days} days ago)."
            else:
                return 0, "Domain age is safe (older than 6 months)."
        return 20, "Could not determine exact domain age."
    except Exception as e:
        return 20, "Failed to retrieve WHOIS record."

def check_ssl(url):
    domain = urlparse(url).netloc.split(':')[0]
    if not domain:
        return False, "No valid domain for SSL check."
    try:
        context = ssl.create_default_context()
        with socket.create_connection((domain, 443), timeout=3) as sock:
            with context.wrap_socket(sock, server_hostname=domain) as ssock:
                return True, "SSL Certificate is valid."
    except Exception as e:
        return False, f"SSL check failed or timed out."

def analyze_url(url):
    score = 0
    reasons = []
    
    # 1. Provide protocol if omitted, standardizes URL format
    if not url.startswith('http'):
        url = 'http://' + url

    # 1. HTTPS Check (20 pts)
    if not check_https(url):
        score += 20
        reasons.append("Connection is not over HTTPS.")
    
    # 2. Suspicious Symbols (20 pts)
    sym_reasons = check_suspicious_symbols(url)
    if sym_reasons:
        score += 20
        reasons.extend(sym_reasons)
        
    # 3. IP Address Usage (20 pts)
    if check_ip_address(url):
        score += 20
        reasons.append("URL uses an IP Address instead of a domain name.")
        
    # 4. Domain Age (up to 30 pts)
    age_penalty, age_reason = check_domain_age(url)
    score += age_penalty
    if age_penalty > 0:
        reasons.append(age_reason)
        
    # 5. SSL Check (10 pts)
    ssl_valid, ssl_reason = check_ssl(url)
    if not ssl_valid:
        score += 10
        reasons.append(ssl_reason)
    
    # Cap score at 100
    score = min(score, 100)
    
    # Determine Status
    if score <= 30:
        status = "Safe Website"
        color = "green"
    elif score <= 70:
        status = "Suspicious Website"
        color = "yellow"
    else:
        status = "High Risk Fake Website"
        color = "red"
        
    return {
        "score": score,
        "reasons": reasons,
        "status": status,
        "color": color
    }

# Routes
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/detect', methods=['POST'])
def detect():
    data = request.json
    url = data.get('url', '').strip()
    
    if not url:
        return jsonify({"error": "Please provide a valid URL"}), 400
        
    result = analyze_url(url)
    
    # Save to history
    conn = get_db_connection()
    conn.execute('INSERT INTO history (website_url, risk_score, status) VALUES (?, ?, ?)',
                 (url, result['score'], result['status']))
    conn.commit()
    conn.close()
    
    return jsonify(result)

@app.route('/api/reviews', methods=['GET', 'POST'])
def handle_reviews():
    if request.method == 'POST':
        data = request.json
        user_name = data.get('user_name')
        website_url = data.get('website_url')
        review_text = data.get('review_text')
        rating = data.get('rating', 5)
        
        if not user_name or not website_url or not review_text:
            return jsonify({"error": "Missing required fields"}), 400
            
        conn = get_db_connection()
        conn.execute('INSERT INTO reviews (user_name, website_url, review_text, rating) VALUES (?, ?, ?, ?)',
                     (user_name, website_url, review_text, rating))
        conn.commit()
        conn.close()
        return jsonify({"message": "Review added successfully!"}), 201
        
    else:
        # GET reviews, optional filter by website
        website_url = request.args.get('website_url')
        conn = get_db_connection()
        if website_url:
            reviews = conn.execute('SELECT * FROM reviews WHERE website_url = ? ORDER BY timestamp DESC', (website_url,)).fetchall()
        else:
            reviews = conn.execute('SELECT * FROM reviews ORDER BY timestamp DESC LIMIT 50').fetchall()
        conn.close()
        
        return jsonify([dict(row) for row in reviews])

@app.route('/api/history', methods=['GET'])
def get_history():
    conn = get_db_connection()
    history = conn.execute('SELECT * FROM history ORDER BY timestamp DESC LIMIT 10').fetchall()
    conn.close()
    return jsonify([dict(row) for row in history])

if __name__ == '__main__':
    app.run(debug=True, port=5000)
