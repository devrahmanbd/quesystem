# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/auth.spec.ts >> owner can sign in and reach dashboard
- Location: tests/e2e/auth.spec.ts:11:1

# Error details

```
Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - link "Que home" [ref=e4] [cursor=pointer]:
      - /url: /
      - img "Que" [ref=e5]
    - generic [ref=e14]:
      - heading "Welcome back" [level=1] [ref=e15]
      - paragraph [ref=e16]: Sign in to your dashboard.
      - button "Continue with Google" [ref=e17]:
        - img [ref=e18]
        - text: Continue with Google
      - generic [ref=e23]: or
      - generic [ref=e26]:
        - textbox "Email" [ref=e27]:
          - /placeholder: you@example.com
          - text: owner-a@test.lovable.dev
        - textbox "Password" [ref=e28]:
          - /placeholder: Password (8+ chars)
          - text: Test1234!
        - button "Sign in" [ref=e29]
        - generic [ref=e30]:
          - button "New here? Create account" [ref=e31]
          - button "Forgot password?" [ref=e32]
      - button "Trouble signing in? Email me a login" [ref=e34]
  - region "Notifications alt+T"
```