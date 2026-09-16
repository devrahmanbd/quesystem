import re

with open("src/styles.css", "r") as f:
    content = f.read()

def strip_css_classes(css_content, class_prefix):
    lines = css_content.split('\n')
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]

        # Check if the line contains the class prefix and is a selector (not a comment or property)
        if class_prefix in line and not line.strip().startswith('/*') and not line.strip().startswith('//') and '{' not in line and not line.strip().endswith(';'):
            # Look ahead for the opening brace
            j = i
            while j < len(lines) and '{' not in lines[j]:
                j += 1

            if j < len(lines) and '{' in lines[j]:
                # Found the start of a block to skip
                brace_count = lines[j].count('{') - lines[j].count('}')
                k = j + 1
                while k < len(lines) and brace_count > 0:
                    brace_count += lines[k].count('{')
                    brace_count -= lines[k].count('}')
                    k += 1
                i = k
                continue

        out.append(line)
        i += 1
    return '\n'.join(out)

new_content = strip_css_classes(content, '.que-public')
with open("src/styles.css", "w") as f:
    f.write(new_content)
