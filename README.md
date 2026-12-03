# Personal Website

JeonJimin.com is a personal portfolio with project collections, individual project pages, a blog and an About page. The site is built from HTML templates, CSS, JavaScript and JSON content. A Python build script generates static HTML with no runtime server or external package dependencies.

## Run locally

Use Python 3.10 or later. From the repository root:

```sh
python3 build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost:8000](http://localhost:8000). Run the build again after editing content, templates or assets.
