/* 
   Global Catalog Logic
   - Orientation Control
*/

document.addEventListener('DOMContentLoaded', () => {
    // Detect if running in PWA mode
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || window.navigator.standalone === true;
    if (isStandalone) {
        localStorage.setItem('pwa_installed', 'true');
        localStorage.removeItem('pwa_user_reset');
    }

    initOrientationControl();
    initDragToScroll();
});

/* --- Orientation Control --- */
function initOrientationControl() {
    if (!document.querySelector('.orientation-overlay')) {
        const overlay = document.createElement('div');
        overlay.className = 'orientation-overlay';
        overlay.innerHTML = `
            <svg class="rotate-device-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="5" y="2" width="14" height="20" rx="2" stroke="white" />
                <path d="M12 18h.01" stroke="white" stroke-linecap="round" />
                <path d="M17 7l3-3m0 0l-3-3m3 3H10a5 5 0 0 0-5 5v2" stroke="var(--accent-color)" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <div class="orientation-text">
                <p class="en-text">PLEASE ROTATE YOUR DEVICE</p>
                <h2 class="ar-text">يرجى تدوير الجهاز</h2>
            </div>
        `;
        document.body.appendChild(overlay);
    }
}

/* --- Global Drag-to-Scroll Support --- */
function initDragToScroll() {
    const scrollables = document.querySelectorAll('.scrollable-element');
    scrollables.forEach(slider => {
        let isDown = false;
        let startX;
        let startY;
        let scrollLeft;
        let scrollTop;

        // Mouse Events
        slider.addEventListener('mousedown', (e) => {
            isDown = true;
            slider.style.cursor = 'grabbing';
            startX = e.pageX - slider.offsetLeft;
            startY = e.pageY - slider.offsetTop;
            scrollLeft = slider.scrollLeft;
            scrollTop = slider.scrollTop;
        });
        
        slider.addEventListener('mouseleave', () => {
            isDown = false;
            slider.style.cursor = 'grab';
        });
        
        slider.addEventListener('mouseup', () => {
            isDown = false;
            slider.style.cursor = 'grab';
        });
        
        slider.addEventListener('mousemove', (e) => {
            if (!isDown || document.body.classList.contains('swipe-confirmed')) return;
            e.preventDefault();
            const x = e.pageX - slider.offsetLeft;
            const y = e.pageY - slider.offsetTop;
            const walkX = (x - startX) * 1.5; 
            const walkY = (y - startY) * 1.5;
            slider.scrollLeft = scrollLeft - walkX;
            slider.scrollTop = scrollTop - walkY;
        });

        // Touch Events
        slider.addEventListener('touchstart', (e) => {
            isDown = true;
            startX = e.touches[0].pageX - slider.offsetLeft;
            startY = e.touches[0].pageY - slider.offsetTop;
            scrollLeft = slider.scrollLeft;
            scrollTop = slider.scrollTop;
        }, { passive: true });
        
        slider.addEventListener('touchend', () => {
            isDown = false;
        }, { passive: true });
        
        slider.addEventListener('touchmove', (e) => {
            if (!isDown || document.body.classList.contains('swipe-confirmed')) return;
            const x = e.touches[0].pageX - slider.offsetLeft;
            const y = e.touches[0].pageY - slider.offsetTop;
            const walkX = (x - startX) * 1.5;
            const walkY = (y - startY) * 1.5;
            slider.scrollLeft = scrollLeft - walkX;
            slider.scrollTop = scrollTop - walkY;
        }, { passive: true });

        // Set initial cursor
        slider.style.cursor = 'grab';
    });
}
