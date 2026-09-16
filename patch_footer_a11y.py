with open("src/components/que-site-footer.tsx", "r") as f:
    content = f.read()

content = content.replace('<Link to="/" className="que-site-footer__brand" title="QUE home">', '<Link to="/" className="que-site-footer__brand" aria-label="QUE home" title="QUE home">')

with open("src/components/que-site-footer.tsx", "w") as f:
    f.write(content)
