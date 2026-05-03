import requests
import urllib.parse
prompt = "A simple cat"
url = f"https://image.pollinations.ai/prompt/{urllib.parse.quote(prompt)}?width=512&height=512&nologo=true"
resp = requests.get(url, timeout=30)
print(resp.status_code)
print(len(resp.content))
