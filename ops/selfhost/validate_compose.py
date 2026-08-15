from pathlib import Path
import sys

import yaml

path = Path(__file__).with_name("docker-compose.production.yml")
config = yaml.safe_load(path.read_text())
services = config.get("services", {})
errors: list[str] = []

required = {"edge", "app", "redis"}
missing = required - set(services)
if missing:
    errors.append(f"Missing required services: {', '.join(sorted(missing))}")

edge_ports = services.get("edge", {}).get("ports", [])
if edge_ports != ["80:80", "443:443"]:
    errors.append("Only edge may publish exactly ports 80:80 and 443:443.")

for name in ("app", "redis"):
    if services.get(name, {}).get("ports"):
        errors.append(f"{name} must not publish host ports.")

networks = config.get("networks", {})
private = networks.get("private_services", {})
if private.get("internal") is not True:
    errors.append("private_services must be declared as an internal network.")

if "private_services" not in services.get("app", {}).get("networks", []):
    errors.append("app must join private_services.")
if "private_services" not in services.get("redis", {}).get("networks", []):
    errors.append("redis must join private_services.")

for name in required:
    security = services.get(name, {}).get("security_opt", [])
    if "no-new-privileges:true" not in security:
        errors.append(f"{name} is missing no-new-privileges hardening.")

if errors:
    print("Compose security validation failed:")
    for error in errors:
        print(f"- {error}")
    sys.exit(1)

print("Compose security validation passed.")
print("Published ports: edge only (80/443)")
print("Private network: internal=true")
print("Service hardening: no-new-privileges present for edge, app, and redis")
