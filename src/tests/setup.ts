// Test environment setup
process.env['NODE_ENV']    = 'test';
process.env['DB_HOST']     = 'localhost';
process.env['DB_PORT']     = '5432';
process.env['DB_NAME']     = 'rj_fintech_test';
process.env['DB_USER']     = 'postgres';
process.env['DB_PASSWORD'] = 'yourpassword';
process.env['DB_SSL']      = 'false';
process.env['DB_POOL_MAX'] = '5';
process.env['JWT_SECRET']  = 'test-secret-key-minimum-32-characters-long!!';
process.env['JWT_EXPIRES_IN'] = '1h';
process.env['LOG_LEVEL']   = 'error';  // suppress logs during tests
process.env['CORS_ORIGIN'] = 'http://localhost:3000';
process.env['RATE_LIMIT_WINDOW_MS'] = '900000';
process.env['RATE_LIMIT_MAX']       = '1000';
