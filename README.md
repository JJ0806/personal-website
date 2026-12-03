# Personal Website

JeonJimin.com is a personal portfolio with project collections, individual project pages, a blog and an About page. The site is built from HTML templates, CSS, JavaScript and JSON content. A Python build script generates static HTML with no runtime server or external package dependencies.

## Run locally

Use Python 3.10 or later. From the repository root:

```sh
python3 build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost:8000](http://localhost:8000). Run the build again after editing content, templates or assets.

## Edit the site

| Path | Contents |
| --- | --- |
| `content/site.json` | Site identity, homepage, About copy and social URLs |
| `content/projects.json` | Project titles, categories, tags, descriptions, sections and optional source URLs |
| `content/posts.json` | Articles, in display order. The first article is the Blog landing page. |
| `templates/` | Shared layout, navigation, footer and page templates |
| `static/assets/site.css` | Typography, page layouts and responsive styles |
| `static/assets/site.js` | Navigation dropdowns and random project selection |
| `build.py` | Static HTML generator |

Project entries belong to either the `funsies` or `serious` group. Use a unique slug made of lowercase letters, digits and hyphens for each project or post. A slug determines the page URL, so keep it stable after publishing. Project collections, random-project choices and related links are generated from these files.

The biography, project descriptions and posts are starter copy. Review the wording before publishing. Add the social profile URLs you want to link in `content/site.json`. Empty social URLs render as inactive icons where the design includes them. The contact section lists configured profiles.

### Add photos

Photo areas start as solid-colour placeholders. Their aspect ratios and corner radii are defined by the `.photo--*` rules. To add a photo, put a file under `static/assets/` and replace the matching placeholder in the template with the same wrapper and an image. Remove `aria-hidden="true"` from the wrapper when the image conveys information and give the image descriptive alternative text.

For example, the About template’s `$portrait` slot can become:

```html
<div class="photo photo--portrait">
  <img src="assets/portrait.webp" alt="Jimin Jeon" width="508" height="657">
</div>
```

## Deployment

Build the site and publish the contents of `dist/` to a static host. Navigation uses relative URLs, so the same output works at a domain root or a repository subpath. The build command is `python3 build.py` and the publish directory is `dist`.

The repository includes the Inter font’s SIL Open Font License in `static/assets/inter-OFL.txt`.
