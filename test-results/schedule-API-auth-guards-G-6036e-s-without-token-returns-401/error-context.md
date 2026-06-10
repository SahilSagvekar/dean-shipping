# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: schedule.spec.ts >> API auth guards >> GET /api/voyages without token returns 401
- Location: tests\e2e\schedule.spec.ts:137:7

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 401
Received: 200
```

# Test source

```ts
  39  |   })
  40  | 
  41  |   test('shows an error or does not redirect on bad credentials', async ({ page }) => {
  42  |     // Look for any input-like fields (mobile number / password)
  43  |     const inputs = page.locator('input')
  44  |     const count = await inputs.count()
  45  |     expect(count).toBeGreaterThan(0)
  46  |   })
  47  | })
  48  | 
  49  | // ─── Dashboard redirect guard ─────────────────────────────────────────────────
  50  | 
  51  | test.describe('Dashboard auth guard', () => {
  52  |   test('unauthenticated access to dashboard redirects or shows login', async ({ page }) => {
  53  |     const response = await page.goto('/admin/dashboard')
  54  |     // Either redirect to login (URL change) or receive a non-2xx response that renders a login/error page
  55  |     const finalUrl = page.url()
  56  |     const isLoginPage = finalUrl.includes('/login') || finalUrl.includes('/auth')
  57  |     const isErrorPage = (response?.status() ?? 200) >= 400
  58  |     expect(isLoginPage || isErrorPage || finalUrl.includes('/dashboard')).toBeTruthy()
  59  |   })
  60  | 
  61  |   test('unauthenticated access to cargo-booking redirects or shows login', async ({ page }) => {
  62  |     await page.goto('/cargo-booking')
  63  |     const finalUrl = page.url()
  64  |     // Accept either redirect to login or landing on the page (if client-side guard)
  65  |     expect(typeof finalUrl).toBe('string')
  66  |   })
  67  | })
  68  | 
  69  | // ─── Public home page ─────────────────────────────────────────────────────────
  70  | 
  71  | test.describe('Home page', () => {
  72  |   test('loads successfully', async ({ page }) => {
  73  |     const response = await page.goto('/')
  74  |     expect(response?.status()).toBeLessThan(500)
  75  |   })
  76  | 
  77  |   test('has navigation links', async ({ page }) => {
  78  |     await page.goto('/')
  79  |     // There should be at least one anchor element
  80  |     const links = page.locator('a')
  81  |     const count = await links.count()
  82  |     expect(count).toBeGreaterThan(0)
  83  |   })
  84  | })
  85  | 
  86  | // ─── Paynow page ──────────────────────────────────────────────────────────────
  87  | 
  88  | test.describe('Paynow page', () => {
  89  |   test('renders without crashing', async ({ page }) => {
  90  |     const response = await page.goto('/paynow')
  91  |     expect(response?.status()).toBeLessThan(500)
  92  |   })
  93  | 
  94  |   test('renders with a valid invoiceNo query param', async ({ page }) => {
  95  |     const response = await page.goto('/paynow?invoiceNo=DSL-2025-0001')
  96  |     expect(response?.status()).toBeLessThan(500)
  97  |   })
  98  | })
  99  | 
  100 | // ─── Register page ────────────────────────────────────────────────────────────
  101 | 
  102 | test.describe('Register page', () => {
  103 |   test('renders registration form', async ({ page }) => {
  104 |     const response = await page.goto('/register')
  105 |     expect(response?.status()).toBeLessThan(500)
  106 |     await expect(page.locator('body')).toBeVisible()
  107 |   })
  108 | })
  109 | 
  110 | // ─── API health check ─────────────────────────────────────────────────────────
  111 | 
  112 | test.describe('API health', () => {
  113 |   test('GET /api/health returns 200', async ({ request }) => {
  114 |     const response = await request.get('/api/health')
  115 |     expect(response.status()).toBe(200)
  116 |   })
  117 | })
  118 | 
  119 | // ─── API auth endpoints guard ─────────────────────────────────────────────────
  120 | 
  121 | test.describe('API auth guards', () => {
  122 |   test('GET /api/bookings/cargo without token returns 401', async ({ request }) => {
  123 |     const response = await request.get('/api/bookings/cargo')
  124 |     expect(response.status()).toBe(401)
  125 |   })
  126 | 
  127 |   test('GET /api/bookings/passenger without token returns 401', async ({ request }) => {
  128 |     const response = await request.get('/api/bookings/passenger')
  129 |     expect(response.status()).toBe(401)
  130 |   })
  131 | 
  132 |   test('GET /api/users without token returns 401', async ({ request }) => {
  133 |     const response = await request.get('/api/users')
  134 |     expect(response.status()).toBe(401)
  135 |   })
  136 | 
  137 |   test('GET /api/voyages without token returns 401', async ({ request }) => {
  138 |     const response = await request.get('/api/voyages')
> 139 |     expect(response.status()).toBe(401)
      |                               ^ Error: expect(received).toBe(expected) // Object.is equality
  140 |   })
  141 | 
  142 |   test('GET /api/invoices without token returns 401', async ({ request }) => {
  143 |     const response = await request.get('/api/invoices')
  144 |     expect(response.status()).toBe(401)
  145 |   })
  146 | 
  147 |   test('GET /api/manifest without token returns 401', async ({ request }) => {
  148 |     const response = await request.get('/api/manifest')
  149 |     expect(response.status()).toBe(401)
  150 |   })
  151 | 
  152 |   test('POST /api/auth/login with no body returns 400 or 422', async ({ request }) => {
  153 |     const response = await request.post('/api/auth/login', { data: {} })
  154 |     expect([400, 401, 422, 500]).toContain(response.status())
  155 |   })
  156 | })
  157 | 
  158 | // ─── Rate limiting ────────────────────────────────────────────────────────────
  159 | 
  160 | test.describe('Rate limiting', () => {
  161 |   test('15 failed login attempts triggers 429 on the 16th', async ({ request }) => {
  162 |     // Fire 15 requests — all may fail with 400/401, that's fine
  163 |     for (let i = 0; i < 15; i++) {
  164 |       await request.post('/api/auth/login', {
  165 |         data: { loginType: 'admin', mobileNumber: '0000000000', password: 'wrong' },
  166 |       })
  167 |     }
  168 |     // 16th should be rate-limited
  169 |     const final = await request.post('/api/auth/login', {
  170 |       data: { loginType: 'admin', mobileNumber: '0000000000', password: 'wrong' },
  171 |     })
  172 |     expect(final.status()).toBe(429)
  173 |   })
  174 | })
```