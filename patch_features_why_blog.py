for file in ["src/components/que-features-page.tsx", "src/components/que-why-page.tsx", "src/components/que-pricing-page.tsx", "src/routes/about.tsx", "src/routes/blog.tsx", "src/components/que-docs-app.tsx"]:
    with open(file, "r") as f:
        content = f.read()

    # The original file might have <main> or <main className="...">
    content = content.replace('<main>', '<main id="que-main-content">')
    content = content.replace('<main className="pt-16">', '<main id="que-main-content" className="pt-16">')
    content = content.replace('<main className="que-marketing-page">', '<main id="que-main-content" className="que-marketing-page">')

    with open(file, "w") as f:
        f.write(content)
