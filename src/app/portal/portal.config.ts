/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Where the app finds ledgiq-backend.
// TODO (production): set PRODUCTION_API to the URL where ledgiq-backend is deployed.
const LOCAL_API = 'http://localhost:8090';
const PRODUCTION_API = 'https://ledgiq-backend.onrender.com';

const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_BASE = isLocal ? LOCAL_API : PRODUCTION_API;
