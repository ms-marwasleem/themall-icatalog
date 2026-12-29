/**
 * iCATALOG <-> dashboard bridge. The mall page (features) and the location page (nearby places + map) show what is set in the dashboard
 * (project.highlights / landmarks / mapPin / mapImage, sent by /api/data as data.project). Without it the pages keep their built-in content.
 */
(function () {
    const ICONS = {
        overview: '<rect x="3" y="3" width="7.5" height="9" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.5"/><rect x="13.5" y="12" width="7.5" height="9" rx="1.5"/><rect x="3" y="15.5" width="7.5" height="5.5" rx="1.5"/>',
        employees: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.6 3.3-5.4 6-5.4s5.4 1.8 6 5.4"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.3c2.6-.2 4.5 1.3 5 4.2"/>',
        units: '<path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6M7.5 11h.01M12 11h.01M16.5 11h.01"/>',
        ppm: '<path d="M4 20V9M10 20V4M16 20v-8M22 20H2"/><path d="M13 9l3-3 3 3" opacity=".7"/>',
        phases: '<path d="M4 20V4M4 6h12l-2 3.5L16 13H4"/><path d="M20 20v-6" opacity=".6"/>',
        locations: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
        plans: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
        custom: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/>',
        project: '<path d="M3 21h18M5 21V10l7-6 7 6v11"/><path d="M9 21v-5h6v5"/>',
        links: '<path d="M4 4h16v12H8l-4 4V4z"/><path d="M8 9h8M8 12.5h5"/>',
        clients: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-4 4-6 7.5-6s6.7 2 7.5 6"/><path d="M18 4l1 1.8L21 6l-1.4 1.4.3 2L18 8.5 16.1 9.4l.3-2L15 6l2-.2L18 4z" opacity=".7"/>',
        reports: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 17v-3M12 17v-6M15 17v-4"/>',
        home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
        image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
        pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
        layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 17.5l9 5 9-5" opacity=".6"/>',
        calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="3"/><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01"/>',
        star: '<path d="M12 3.5l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.9-5.3 2.9 1-6L3.3 9.9l6-.9L12 3.5z"/>',
        user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-4 4-6 7.5-6s6.7 2 7.5 6"/>',
        mosque: '<path d="M2.5 21h19M4.5 21v-7h10v7"/><path d="M4.5 14a5 5 0 0110 0M9.5 9V7M10.6 5.2a1.4 1.4 0 11-1.1-2 1.8 1.8 0 001.1 2z"/><path d="M18 21V10l1.2-2 1.2 2v11M18 14h2.4M9.5 21v-3a1.4 1.4 0 012.8 0v3"/>',
        school: '<path d="M2 9l10-5 10 5-10 5L2 9z"/><path d="M6 11.5V16c3 2.5 9 2.5 12 0v-4.5"/>',
        metro: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M8 21l2-4M16 21l-2-4M8.5 9h7M9 13h.01M15 13h.01"/>',
        hospital: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
        club: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
        gamepad: '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 11.5h.01M18 13.5h.01"/>',
        fountain: '<path d="M3 21h18M5 21l1.2-3.5h11.6L19 21"/><path d="M12 17.5V8M12 8c0-3-3-4-5.2-2.4M12 8c0-3 3-4 5.2-2.4M12 12c-1-3-5-3.4-7.4-1.6M12 12c1-3 5-3.4 7.4-1.6"/><path d="M9 14.5c-.5-1-.5-2 0-3M15 14.5c.5-1 .5-2 0-3" opacity=".6"/>',
        play: '<path d="M2.5 21h19"/><path d="M4 21V5h4v16M4 9h4M4 13h4M4 17h4"/><path d="M8 7c5 0 8 4.5 9 14" /><circle cx="18.5" cy="8" r="2"/>',
        food: '<path d="M6 3v6a3 3 0 003 3v9M12 3v6a3 3 0 01-3 3M9 3v5"/><path d="M18 21V3c-2.6 1.6-3.4 5-3.4 8.5H18"/>',
        plaza: '<path d="M4 9h11v5a4 4 0 01-4 4H8a4 4 0 01-4-4V9z"/><path d="M15 10h1.4a2.3 2.3 0 010 4.6H15M2.5 21.5h15M7 3.5v2.8M11 3.5v2.8"/>',
        cinema: '<rect x="3" y="10" width="18" height="10.5" rx="1.5"/><path d="M3 10l1.8-5 4.2 1.2L7.2 10M9 6.2l4.2 1.2L11.4 10M13.2 7.4l4.2 1.2L15.6 10"/><path d="M10.2 13.4v4.2l3.6-2.1z"/>',
        elevator: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M12 3v18M8 9.5l1.7-2.2 1.7 2.2M12.6 14.5l1.7 2.2 1.7-2.2"/>',
        car: '<path d="M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v2.5M20 16v2.5"/><circle cx="7.5" cy="13.5" r=".6"/><circle cx="16.5" cy="13.5" r=".6"/>',
        drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"/><path d="M9.5 15a2.5 2.5 0 002.5 2.5" opacity=".6"/>',
        download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4.5 19.5h15"/>',
        refresh: '<path d="M20 11a8 8 0 00-14.5-4M4 5v3.5h3.5"/><path d="M4 13a8 8 0 0014.5 4M20 19v-3.5h-3.5"/>',
        table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/>',
        store: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9c0 2 3 2 4 0 1 2 3 2 4 0 1 2 3 2 4 0 1 2 4 2 4 0"/><path d="M10 20v-5h4v5"/>',
        wc: '<circle cx="7.5" cy="4.5" r="1.6"/><circle cx="16.5" cy="4.5" r="1.6"/><path d="M5 20v-7H4l1.5-5h4L11 13h-1v7zM14.5 20v-5h-1.5l2-6h3l2 6H18v5z"/>',
        escalator: '<path d="M3 19h4l6-7h4l4-5"/><path d="M3 15h2.5l5-6H15l6-4" opacity=".55"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        back: '<path d="M4 12h16M14 6l6 6-6 6"/>',
        palette: '<path d="M12 3a9 9 0 100 18c1.4 0 2-.9 2-1.8 0-.9-.6-1.3-.6-2.2 0-1 .8-1.7 1.8-1.7H17a4 4 0 004-4c0-4.4-4-8.3-9-8.3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.2" r="1.1"/><circle cx="14.5" cy="7.2" r="1.1"/>',
        whatsapp: '<path d="M4 20l1.3-4.2A8 8 0 118 18.8L4 20z"/><path d="M9 9.5c.3 2.5 2.5 4.8 5.5 5.5l1-1.2-1.8-.9-.8.6c-.9-.4-1.7-1.2-2.1-2.1l.6-.8-.9-1.8L9 9.5z"/>',
        phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z"/>',
        mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    };
    const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ICONS.pin}</svg>`;
    const AR = d => String(d).replace(/\d/g, c => '٠١٢٣٤٥٦٧٨٩'[c]);
    const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const HL = { floors: 'أدوار', units: 'وحدة تجارية', wc: 'دورة مياه', escalators: 'سلالم كهربائية', games: 'منطقة ألعاب', prayer: 'مصلى', garage: 'جراج سيارات', fountain: 'نافورة راقصة' };
    const nm = x => (x.name && x.name.ar) || HL[x.id] || x.id || '';
    /** Start: render(project) now and again whenever fresh dashboard data arrives. */
    async function start(render) {
        let last = '';
        if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })); // the page's own DOMContentLoaded code runs first
        const go = d => { const p = d && d.project; if (!p) return; const k = JSON.stringify(p); if (k === last) return; last = k; render(p); };
        window.addEventListener('thaMallDataEvent', e => { const x = e.detail; if (x && x.event === 'loaded' && x.data) go(x.data); });
        try { const r = await ThaMallDB.load(); go(r.data); } catch (e) { /* the page keeps its built-in content */ }
    }
    window.DashPages = { svg, AR, esc, nm, start, ICONS };
})();
