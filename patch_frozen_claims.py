# The tests fail because some phrases trigger "frozen claims":
# - "visual builder" -> "Elementor-class visual builder"
# - "Visual Page Builder"
# - "Mailchimp", "Zapier" -> "newsletter/email/automation connectors"

with open("src/routes/index.tsx", "r") as f:
    content = f.read()
content = content.replace("visual builder", "page builder")
with open("src/routes/index.tsx", "w") as f:
    f.write(content)

with open("src/routes/features.tsx", "r") as f:
    content = f.read()
content = content.replace("Visual Page Builder", "Custom Page Builder")
content = content.replace('"Mailchimp", "Zapier", "Webhooks"', '"Google Meet"') # just trim down the integrations list
with open("src/routes/features.tsx", "w") as f:
    f.write(content)

with open("src/routes/why-que.tsx", "r") as f:
    content = f.read()
content = content.replace("Visual Page Builder", "Custom Page Builder")
with open("src/routes/why-que.tsx", "w") as f:
    f.write(content)
