# curl -H "Authorization: YOUR_API_KEY" \
#   "https://api.pexels.com/v1/search?query=nature&per_page=1"
# type: ignore

import os
import requests
from dotenv import load_dotenv

load_dotenv()


def get_images(query, per_page=1):
    api_key = os.getenv("PEXELS_API_KEY")
    if not api_key:
        raise ValueError("PEXELS_API_KEY environment variable not set")
    
    url = f"https://api.pexels.com/v1/search?query={query}&per_page={per_page}"
    headers = {"Authorization": api_key}
    response = requests.get(url, headers=headers)
    return response.json()


if __name__ == "__main__":
    result = get_images("nature", per_page=1)
    print(result)