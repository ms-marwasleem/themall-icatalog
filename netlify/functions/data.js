/**
 * ThaMall iCatalog — Data API (Netlify Function)
 * ================================================
 * GET  /.netlify/functions/data  → returns current catalog data
 * POST /.netlify/functions/data  → saves new catalog data (requires auth)
 *
 * Uses Netlify Blobs as the persistent key-value store.
 * Falls back to serving /data.json if no blob exists yet (first deploy).
 *
 * Auth: POST requires header  X-Admin-Key: <ADMIN_PASSWORD>
 * Set ADMIN_PASSWORD in Netlify Environment Variables (default: admin123)
 */

import { getStore } from '@netlify/blobs';
import { readFile } from 'fs/promises';
import { join } from 'path';

const BLOB_KEY = 'catalog-data';

const corsHeaders = {
    'Access-Control-Allow-Origin':  '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
    'Content-Type': 'application/json'
};

export default async (req, context) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    const store = getStore('catalog-data');

    // ── GET: return current data ──────────────────────────────────────────
    if (req.method === 'GET') {
        try {
            const data = await store.get(BLOB_KEY, { type: 'json' });
            if (data) {
                return Response.json(data, { headers: corsHeaders });
            }
        } catch (e) {
            console.log('[data fn] Blob empty, falling back to data.json:', e.message);
        }

        // Fallback 1: Fetch static data.json from the request origin (robust in serverless production)
        try {
            const origin = new URL(req.url).origin;
            const staticRes = await fetch(`${origin}/data.json?_cb=${Date.now()}`);
            if (staticRes.ok) {
                const raw = await staticRes.text();
                return new Response(raw, { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }
        } catch (e) {
            console.log('[data fn] Static fetch fallback failed:', e.message);
        }

        // Fallback 2: serve the static data.json from the local project filesystem
        try {
            const filePath = join(context.site?.root || process.cwd(), 'data.json');
            const raw = await readFile(filePath, 'utf-8');
            return new Response(raw, { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        } catch (e) {
            return Response.json({ error: 'No data found' }, { status: 404, headers: corsHeaders });
        }
    }

    // ── POST: save new data ───────────────────────────────────────────────
    if (req.method === 'POST') {
        // Auth check
        const adminKey   = req.headers.get('X-Admin-Key') || '';
        const adminPass  = process.env.ADMIN_PASSWORD || 'admin';

        if (adminKey !== adminPass) {
            return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });
        }

        try {
            const body = await req.json();
            body._savedAt = new Date().toISOString();
            await store.setJSON(BLOB_KEY, body);
            return Response.json({ ok: true, savedAt: body._savedAt }, { headers: corsHeaders });
        } catch (e) {
            console.error('[data fn] Save failed:', e);
            return Response.json({ error: e.message }, { status: 500, headers: corsHeaders });
        }
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });
};

export const config = {
    path: ['/api/data', '/.netlify/functions/data']
};
