with open("src/routes/index.tsx", "r") as f:
    content = f.read()

# Add id="que-main-content" to the main element so the skip link works
content = content.replace('<main>', '<main id="que-main-content">')

with open("src/routes/index.tsx", "w") as f:
    f.write(content)
