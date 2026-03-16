document.addEventListener('DOMContentLoaded', () => {
    initParticles();
    
    // Elements
    const detectForm = document.getElementById('detectForm');
    const urlInput = document.getElementById('urlInput');
    const detectBtn = document.getElementById('detectBtn');
    const btnSpinner = document.getElementById('btnSpinner');
    const resultsSection = document.getElementById('resultsSection');
    const statusText = document.getElementById('statusText');
    const reasonsList = document.getElementById('reasonsList');
    const statusIconContainer = document.getElementById('statusIcon');
    
    const reviewForm = document.getElementById('reviewForm');
    const reviewsContainer = document.getElementById('reviewsContainer');
    const historyList = document.getElementById('historyList');

    let gaugeChartInstance = null;

    // Star Rating Logic
    let currentRating = 5;
    const starSpans = document.querySelectorAll('#starInput span');
    
    starSpans.forEach(star => {
        star.addEventListener('click', () => {
            currentRating = parseInt(star.getAttribute('data-val'));
            updateStars(currentRating);
        });
        star.addEventListener('mouseover', () => {
            const val = parseInt(star.getAttribute('data-val'));
            starSpans.forEach(s => {
                if(parseInt(s.getAttribute('data-val')) <= val) s.classList.add('hovered');
                else s.classList.remove('hovered');
            });
        });
        star.addEventListener('mouseout', () => {
            starSpans.forEach(s => s.classList.remove('hovered'));
            updateStars(currentRating);
        });
    });

    function updateStars(rating) {
        starSpans.forEach(star => {
            if (parseInt(star.getAttribute('data-val')) <= rating) {
                star.classList.add('active');
            } else {
                star.classList.remove('active');
            }
        });
    }

    // Fetch initial data
    fetchHistory();
    fetchReviews();

    // Form Submissions
    detectForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const url = urlInput.value.trim();
        if (!url) return;

        // UI State
        resultsSection.classList.add('hidden');
        btnSpinner.classList.remove('hidden');
        detectBtn.querySelector('span').textContent = 'Analyzing...';
        detectBtn.disabled = true;

        try {
            const response = await fetch('/api/detect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });

            const data = await response.json();
            
            if (response.ok) {
                displayResults(data);
                fetchHistory(); // Refresh history
            } else {
                alert(data.error || "An error occurred during detection.");
            }
        } catch (error) {
            console.error("Detection Error:", error);
            alert("Failed to connect to the server.");
        } finally {
            btnSpinner.classList.add('hidden');
            detectBtn.querySelector('span').textContent = 'Detect Risk';
            detectBtn.disabled = false;
        }
    });

    reviewForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const reviewData = {
            user_name: document.getElementById('reviewName').value.trim(),
            website_url: document.getElementById('reviewUrl').value.trim(),
            review_text: document.getElementById('reviewText').value.trim(),
            rating: currentRating
        };

        try {
            const response = await fetch('/api/reviews', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(reviewData)
            });

            if (response.ok) {
                reviewForm.reset();
                currentRating = 5;
                updateStars(5);
                fetchReviews(); // Refresh reviews list
            } else {
                const data = await response.json();
                alert(data.error || "Failed to submit review.");
            }
        } catch (error) {
            console.error("Review Error:", error);
            alert("Failed to submit review.");
        }
    });

    // Display Functions
    function displayResults(data) {
        // Show section
        resultsSection.classList.remove('hidden');
        
        // Render text
        statusText.textContent = data.status;
        statusText.className = 'status-text'; // Reset classes
        statusIconContainer.innerHTML = ''; // reset icon
        
        let colorHex = '#38bdf8'; // Safe default
        if (data.color === 'green') {
            statusText.classList.add('status-safe');
            colorHex = '#10b981';
            statusIconContainer.innerHTML = '<i class="fa-solid fa-lock lock-anim"></i>';
        } else if (data.color === 'yellow') {
            statusText.classList.add('status-suspicious');
            colorHex = '#f59e0b';
            statusIconContainer.innerHTML = '<i class="fa-solid fa-triangle-exclamation pulse-anim" style="color:var(--warn-color)"></i>';
        } else if (data.color === 'red') {
            statusText.classList.add('status-dangerous');
            colorHex = '#ef4444';
            statusIconContainer.innerHTML = '<i class="fa-solid fa-skull-crossbones pulse-anim"></i>';
        }

        // Render Reasons
        reasonsList.innerHTML = '';
        if (data.reasons.length === 0) {
            const li = document.createElement('li');
            li.innerHTML = '<i class="fa-solid fa-check" style="color:var(--safe-color);"></i> No suspicious indicators found. The AI models determine this site is likely safe.';
            li.style.borderLeftColor = colorHex;
            reasonsList.appendChild(li);
        } else {
            data.reasons.forEach(reason => {
                const li = document.createElement('li');
                li.style.borderLeftColor = colorHex;
                
                let icon = '<i class="fa-solid fa-circle-exclamation"></i>';
                
                const googleLink = `<a href="https://www.google.com/search?q=${encodeURIComponent('Why is it risky if ' + reason.toLowerCase())}" target="_blank" class="google-help-link"><i class="fa-brands fa-google"></i> Learn why</a>`;
                
                li.innerHTML = `<div>${icon} ${reason}</div>${googleLink}`;
                reasonsList.appendChild(li);
            });
        }

        // Auto-fill review URL
        document.getElementById('reviewUrl').value = urlInput.value.trim();

        // Render Gauge Chart
        renderGaugeChart(data.score);
        
        // Scroll to results
        resultsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function renderGaugeChart(score) {
        const ctx = document.getElementById('gaugeChart').getContext('2d');
        
        if (gaugeChartInstance) {
            gaugeChartInstance.destroy();
        }

        const safeColor = '#10b981';
        const suspColor = '#f59e0b';
        const dangColor = '#ef4444';

        // Gauge Needle Plugin
        const gaugeNeedle = {
            id: 'gaugeNeedle',
            afterDraw: (chart) => {
                const angle = Math.PI + (score / 100 * Math.PI);
                
                const ctx = chart.ctx;
                const meta = chart.getDatasetMeta(0);
                if (!meta.data[0]) return;
                
                const cx = meta.data[0].x;
                const cy = meta.data[0].y;
                const outerRadius = meta.data[0].outerRadius;
                const needleLength = outerRadius - 15;
                
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(angle);
                ctx.beginPath();
                ctx.moveTo(0, -4);
                ctx.lineTo(needleLength, 0);
                ctx.lineTo(0, 4);
                // Electric blue needle
                ctx.fillStyle = '#38bdf8';
                ctx.shadowBlur = 10;
                ctx.shadowColor = '#38bdf8';
                ctx.fill();
                ctx.restore();
                
                // Draw center circle
                ctx.save();
                ctx.beginPath();
                ctx.arc(cx, cy, 10, 0, Math.PI * 2);
                ctx.fillStyle = '#1e293b';
                ctx.fill();
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 3;
                ctx.stroke();
                ctx.restore();
            }
        };

        gaugeChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Safe', 'Suspicious', 'Dangerous'],
                datasets: [{
                    data: [30, 40, 30],
                    backgroundColor: [safeColor, suspColor, dangColor],
                    borderWidth: 0,
                    circumference: 180,
                    rotation: 270,
                    cutout: '85%' // makes it look thinner/more cyber
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: { enabled: false }
                },
                animation: {
                    animateScale: true,
                    animateRotate: true
                }
            },
            plugins: [gaugeNeedle, {
                id: 'textCenter',
                beforeDraw: function(chart) {
                    var width = chart.width,
                        height = chart.height,
                        ctx = chart.ctx;

                    ctx.restore();
                    var fontSize = (height / 80).toFixed(2);
                    ctx.font = "800 " + fontSize + "em Outfit";
                    ctx.textBaseline = "middle";
                    ctx.fillStyle = "#f8fafc";

                    var text = score + "%",
                        textX = Math.round((width - ctx.measureText(text).width) / 2),
                        textY = height / 1.5;

                    ctx.fillText(text, textX, textY);
                    
                    var labelFontSize = (height / 150).toFixed(2);
                    ctx.font = "600 " + labelFontSize + "em Outfit";
                    ctx.fillStyle = "#94a3b8";
                    var labelText = "RISK SCORE",
                        labelX = Math.round((width - ctx.measureText(labelText).width) / 2),
                        labelY = height / 1.1;
                    ctx.fillText(labelText, labelX, labelY);
                    ctx.save();
                }
            }]
        });
    }

    // Fetch Data Functions
    async function fetchHistory() {
        try {
            const res = await fetch('/api/history');
            const data = await res.json();
            historyList.innerHTML = '';
            
            data.forEach(item => {
                const li = document.createElement('li');
                li.className = 'history-item';
                
                let bgClass = 'bg-dangerous';
                if (item.risk_score <= 30) bgClass = 'bg-safe';
                else if (item.risk_score <= 70) bgClass = 'bg-suspicious';

                const date = new Date(item.timestamp).toLocaleString();

                li.innerHTML = `
                    <div class="history-header">
                        <span class="history-date">${date}</span>
                        <span class="history-score ${bgClass}">${item.risk_score}% RISK</span>
                    </div>
                    <div class="history-url">${item.website_url}</div>
                `;
                historyList.appendChild(li);
            });
        } catch (e) {
            console.error("Error fetching history:", e);
        }
    }

    async function fetchReviews() {
        try {
            const res = await fetch('/api/reviews');
            const data = await res.json();
            reviewsContainer.innerHTML = '';
            
            if (data.length === 0) {
                reviewsContainer.innerHTML = '<p style="color: var(--text-secondary)">No intelligence reports submitted yet.</p>';
                return;
            }

            data.forEach(item => {
                const div = document.createElement('div');
                div.className = 'review-card';
                const date = new Date(item.timestamp).toLocaleDateString();
                const starsHtml = '★'.repeat(item.rating || 5) + '☆'.repeat(5 - (item.rating || 5));
                const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(item.user_name)}&background=1e293b&color=38bdf8&rounded=true&bold=true`;

                div.innerHTML = `
                    <div class="review-avatar">
                        <img src="${avatarUrl}" alt="${item.user_name}">
                    </div>
                    <div class="review-content">
                        <div class="review-header-info">
                            <div>
                                <div class="review-author">${item.user_name}</div>
                                <div style="color:var(--accent-blue); font-size:0.85rem; word-break: break-all;">Target: ${item.website_url}</div>
                            </div>
                            <div class="review-meta">
                                <span>${date}</span>
                            </div>
                        </div>
                        <div class="review-stars">${starsHtml}</div>
                        <div class="review-text">${item.review_text}</div>
                    </div>
                `;
                reviewsContainer.appendChild(div);
            });
        } catch (e) {
            console.error("Error fetching reviews:", e);
        }
    }

    // Particle background logic
    function initParticles() {
        const particlesContainer = document.getElementById('particles');
        const particleCount = 20;

        for (let i = 0; i < particleCount; i++) {
            createParticle(particlesContainer);
        }
    }

    function createParticle(container) {
        const particle = document.createElement('div');
        particle.classList.add('particle');
        
        const size = Math.random() * 5 + 2; // 2px to 7px
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        
        particle.style.left = `${Math.random() * 100}vw`;
        
        const duration = Math.random() * 10 + 10; // 10s to 20s
        particle.style.animationDuration = `${duration}s`;
        
        const delay = Math.random() * 10;
        particle.style.animationDelay = `${delay}s`;
        
        container.appendChild(particle);
        
        // Remove and recreate
        setTimeout(() => {
            particle.remove();
            createParticle(container);
        }, (duration + delay) * 1000);
    }
});
