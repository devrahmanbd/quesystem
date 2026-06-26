# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> owner can sign in and reach dashboard
- Location: tests/e2e/auth.spec.ts:11:1

# Error details

```
Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - link "QUE" [ref=e4] [cursor=pointer]:
      - /url: /
    - generic [ref=e5]:
      - heading "Welcome back" [level=1] [ref=e6]
      - paragraph [ref=e7]: Sign in to your dashboard.
      - button "Continue with Google" [ref=e8]
      - generic [ref=e9]: or
      - generic [ref=e12]:
        - button "Password" [ref=e13]
        - button "Magic link" [ref=e14]
        - button "Email code" [ref=e15]
        - button "Forgot" [ref=e16]
      - textbox "Email" [ref=e17]: owner-a@test.lovable.dev
      - generic [ref=e18]:
        - textbox "Password" [ref=e19]:
          - /placeholder: Password (8+ chars)
          - text: Test1234!
        - button "Sign in" [ref=e20]
        - button "New here? Create an account" [ref=e21]
      - paragraph [ref=e22]:
        - text: Locked out?
        - link "Contact account recovery" [ref=e23] [cursor=pointer]:
          - /url: /help
  - dialog "Cookie preferences" [ref=e24]:
    - generic [ref=e25]:
      - paragraph [ref=e26]: Cookies & your privacy
      - paragraph [ref=e27]:
        - text: We use essential cookies to run the site, and optional cookies for analytics and marketing. You can change this any time. See our
        - link "cookie policy" [ref=e28] [cursor=pointer]:
          - /url: /legal/cookies
        - text: .
      - generic [ref=e29]:
        - button "Accept all" [ref=e30]
        - button "Reject non-essential" [ref=e31]
        - button "Customize" [ref=e32]
  - region "Notifications alt+T"
```