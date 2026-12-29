// "Request a viewing / call" form of the catalog. Two entry points: a general button on the contact page and a button on every selected unit.
// The request goes to the server (shown to the sales employees in the dashboard). Needs internet only at the moment of sending: nothing else here touches offline use.
(function () {
    const CSS = `
    .inq-ov{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(3,8,33,.72);backdrop-filter:blur(4px);padding:2vmin;direction:rtl;font-family:var(--font-arabic,'IBM Plex Sans Arabic',sans-serif)}
    .inq-card{width:min(560px,96vw);max-height:96vh;overflow:auto;background:#fff;color:#060c33;border-radius:12px;padding:clamp(12px,2.4vmin,22px);box-shadow:0 25px 60px rgba(0,0,0,.5);border-top:3px solid var(--accent-color,#c08e2f)}
    .inq-card h3{margin:0 0 4px;font-size:clamp(.95rem,2.6vmin,1.25rem);color:#060c33;font-weight:700}
    .inq-card .inq-sub{margin:0 0 clamp(6px,1.6vmin,12px);font-size:clamp(.7rem,1.8vmin,.85rem);color:#555}
    .inq-chip{display:inline-block;padding:2px 10px;border-radius:99px;background:rgba(192,142,47,.15);color:#8a6414;font-weight:700;font-size:clamp(.7rem,1.8vmin,.85rem);margin-bottom:clamp(6px,1.4vmin,10px)}
    .inq-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(6px,1.4vmin,10px)}
    .inq-grid .full{grid-column:1/-1}
    .inq-card label{display:block;font-size:clamp(.68rem,1.7vmin,.8rem);color:#333;margin-bottom:2px}
    .inq-card input,.inq-card textarea{width:100%;box-sizing:border-box;border:1px solid #cfd3de;border-radius:8px;padding:clamp(5px,1.2vmin,9px) 10px;font:inherit;font-size:clamp(.8rem,2vmin,.95rem);background:#fafbfd;color:#060c33;direction:rtl}
    .inq-card input[dir=ltr]{direction:ltr;text-align:right}
    .inq-card textarea{min-height:clamp(46px,11vmin,90px);resize:none}
    .inq-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}
    .inq-err{color:#c0392b;font-size:clamp(.7rem,1.8vmin,.85rem);min-height:1.1em;margin-top:6px}
    .inq-acts{display:flex;gap:8px;margin-top:clamp(6px,1.4vmin,10px)}
    .inq-btn{flex:1;border:0;border-radius:99px;padding:clamp(7px,1.6vmin,11px) 14px;font:inherit;font-weight:700;font-size:clamp(.8rem,2vmin,.95rem);cursor:pointer;background:var(--accent-color,#c08e2f);color:#060c33}
    .inq-btn.ghost{background:#eceef4;color:#333;flex:0 0 auto}
    .inq-btn:disabled{opacity:.6;cursor:default}
    .inq-ok{text-align:center;padding:clamp(8px,3vmin,24px) 0}
    .inq-ok b{display:block;font-size:clamp(1rem,3vmin,1.3rem);margin-bottom:6px;color:#1f8f4f}
    .inq-open{display:inline-flex;align-items:center;gap:8px;cursor:pointer;border:0;border-radius:50px;padding:8px 18px;background:var(--accent-color,#dfa843);color:#060c33;font-family:var(--font-arabic,inherit);font-weight:700;font-size:clamp(.8rem,1.8vmin,.95rem);margin-top:6px}
    .detail-actions-row .inq-unit-btn{white-space:nowrap}
    .detail-content.hidden + .detail-actions-row #inq-unit-btn{display:none!important}
    @media (max-height:460px){.inq-card textarea{min-height:34px}.inq-card{padding:10px}.inq-sub{display:none}}`;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const ERR = { nameEmpty: 'الرجاء كتابة الاسم.', phoneBad: 'رقم الهاتف غير صحيح.', emailBad: 'البريد الإلكتروني غير صحيح.', limit: 'تم إرسال عدد كبير من الطلبات. يرجى المحاولة لاحقًا.', tooFast: 'يرجى المحاولة مرة أخرى.', badUnit: 'الوحدة غير معروفة.', offline: 'يلزم الاتصال بالإنترنت لإرسال الطلب. يرجى المحاولة عند توفر الاتصال.', fail: 'تعذّر إرسال الطلب. يرجى المحاولة مرة أخرى.' };
    function open(unit) {
        const t0 = Date.now(), ov = document.createElement('div'); ov.className = 'inq-ov';
        const close = () => ov.remove();
        ov.addEventListener('click', e => { if (e.target === ov) close(); });
        ov.innerHTML = `<form class="inq-card" novalidate>
            <h3>${unit ? 'طلب معاينة أو استفسار' : 'اطلب معاينة أو اتصال'}</h3>
            <p class="inq-sub">اترك بياناتك وسيتواصل معك أحد موظفي المبيعات في أقرب وقت.</p>
            <span class="inq-chip">${unit ? 'الوحدة: ' + unit.replace(/[<>&"]/g, '') : 'طلب عام'}</span>
            <div class="inq-grid">
                <div><label>الاسم *</label><input name="name" maxlength="80" autocomplete="name"></div>
                <div><label>رقم الهاتف *</label><input name="phone" type="tel" dir="ltr" maxlength="30" autocomplete="tel"></div>
                <div class="full"><label>البريد الإلكتروني (اختياري)</label><input name="email" type="email" dir="ltr" maxlength="120" autocomplete="email"></div>
                <div class="full msg"><label>الاستفسار</label><textarea name="msg" maxlength="1000"></textarea></div>
            </div>
            <input class="inq-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
            <div class="inq-err" role="alert"></div>
            <div class="inq-acts"><button class="inq-btn" type="submit">إرسال الطلب</button><button class="inq-btn ghost" type="button" data-x>إلغاء</button></div>
        </form>`;
        const f = ov.firstElementChild, err = f.querySelector('.inq-err'), btn = f.querySelector('[type=submit]');
        f.querySelector('[data-x]').onclick = close;
        f.addEventListener('submit', async e => {
            e.preventDefault(); err.textContent = '';
            const v = n => f.elements[n].value.trim(), phoneDigits = v('phone').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/\D/g, '');
            if (v('name').length < 2) { err.textContent = ERR.nameEmpty; return; }
            if (phoneDigits.length < 8 || phoneDigits.length > 15) { err.textContent = ERR.phoneBad; return; }
            if (v('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v('email'))) { err.textContent = ERR.emailBad; return; }
            if (!navigator.onLine) { err.textContent = ERR.offline; return; }
            btn.disabled = true;
            try {
                const r = await fetch('/api/isales/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: v('name'), phone: v('phone'), email: v('email'), msg: v('msg'), unit: unit || '', website: v('website'), t: Date.now() - t0 }) });
                const j = await r.json().catch(() => ({}));
                if (r.ok && j.ok) { f.innerHTML = '<div class="inq-ok"><b>تم استلام طلبك ✓</b>سيتواصل معك أحد موظفي المبيعات قريبًا.</div><div class="inq-acts"><button class="inq-btn" type="button" data-x>إغلاق</button></div>'; f.querySelector('[data-x]').onclick = close; return; }
                err.textContent = ERR[j.err] || ERR.fail;
            } catch (x) { err.textContent = navigator.onLine ? ERR.fail : ERR.offline; }
            btn.disabled = false;
        });
        document.body.appendChild(ov); f.elements.name.focus();
    }
    window.TMInquiry = { open };
    document.addEventListener('DOMContentLoaded', () => {
        // a button beside "السعر" on the unit panel (floor pages)
        const price = document.getElementById('show-price-trigger');
        if (price) {
            const b = document.createElement('button'); b.id = 'inq-unit-btn'; b.className = 'catalog-action-btn inq-unit-btn'; b.type = 'button';
            b.innerHTML = '<span>اطلب معاينة / استفسر</span>';
            b.addEventListener('click', () => { const c = (document.getElementById('detail-id') || {}).textContent || ''; open(c && c !== '—' ? c.trim() : ''); });
            price.parentNode.insertBefore(b, price);
        }
        // the general button on the contact page
        const side = document.querySelector('.contact-header');
        if (side) { const b = document.createElement('button'); b.type = 'button'; b.className = 'inq-open'; b.textContent = 'اطلب معاينة أو اتصال'; b.addEventListener('click', () => open('')); side.appendChild(b); }
    });
})();
