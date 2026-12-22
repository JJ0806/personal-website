"""Build the website into the dist directory using the Python standard library."""

import json
import re
import shutil
from html import escape
from pathlib import Path, PurePosixPath
from string import Template
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "dist"
GROUPS = {
    "funsies": ("Funsies", "Some fun projects", "projects.html"),
    "serious": ("Bit serious", "Projects in data science, visualisation and machine learning", "serious.html"),
}
SOCIAL_PROFILES = {
    "github": ("GitHub", "github.png", 25, 28),
    "linkedin": ("LinkedIn", "linkedin.svg", 24, 24),
}


def read_json(name):
    return json.loads((ROOT / "content" / f"{name}.json").read_text(encoding="utf-8"))


def render(name, **values):
    source = (ROOT / "templates" / f"{name}.html").read_text(encoding="utf-8")
    return Template(source).substitute(values)


def validate_entries(items, kind):
    seen = set()
    for item in items:
        slug = item["slug"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or slug in seen:
            raise ValueError(f"Invalid or repeated {kind} slug: {slug}")
        seen.add(slug)


def safe_url(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        raise ValueError(f"Expected an HTTPS URL: {url}")
    return escape(url)


def project_url(project):
    return f'project-{project["slug"]}.html'


def post_url(post):
    return f'post-{post["slug"]}.html'


def paragraphs(lines):
    return "".join(f"<p>{escape(line)}</p>" for line in lines)


def photo(variant, image=None):
    if not image:
        return f'<div class="photo photo--{variant}" aria-hidden="true"></div>'

    src = escape(image["src"])
    alt = "" if variant == "project-banner" else escape(image["alt"])
    loading = ' loading="lazy"' if variant in ("project-list", "project-card") else ""
    return (
        f'<div class="photo photo--{variant}">'
        f'<img src="{src}" alt="{alt}"{loading} decoding="async"></div>'
    )


def dropdown(group, projects, current_page):
    name, _, href = GROUPS[group]
    active = ' aria-current="page"' if current_page == href else ""
    links = [f'<a href="{href}"{active}>All {name.lower()} projects</a>']
    links.extend(
        f'<a href="{project_url(project)}">{escape(project["title"])}</a>'
        for project in projects
        if project["group"] == group
    )
    return (
        '<details class="dropdown">'
        f'<summary>{name}</summary>'
        f'<div class="dropdown-panel">{"".join(links)}</div>'
        '</details>'
    )


def social_links(site):
    icons = []
    for platform, (label, filename, width, height) in SOCIAL_PROFILES.items():
        url = site["social"].get(platform)
        if url:
            icon = f'<img src="assets/{filename}" width="{width}" height="{height}" alt="">'
            icons.append(f'<a class="social-icon" href="{safe_url(url)}" aria-label="{label}">{icon}</a>')
    return "".join(icons)


def build_page(site, projects, *, filename, title, description, main, body_class=""):
    site_name = escape(site["name"])
    home = filename == "index.html"
    header = render(
        "header",
        site_name=site_name,
        home_current=' aria-current="page"' if home else "",
        blog_current=' aria-current="page"' if filename == "blog.html" else "",
        funsies=dropdown("funsies", projects, filename),
        serious=dropdown("serious", projects, filename),
    )
    footer = render(
        "footer",
        site_name=site_name,
        social=social_links(site),
        featured_links="".join(
            f'<a href="{project_url(project)}">{escape(project["title"])}</a>'
            for project in projects[:3]
        ),
    )
    return render(
        "base",
        title=f"{escape(title)} | {escape(site['author'])}" if title else escape(site["author"]),
        description=escape(description),
        body_class=body_class,
        header=header,
        main=main,
        footer=footer,
    )


def project_card(project):
    title = escape(project["title"])
    return (
        f'<article class="card">{photo("project-card", project.get("image"))}'
        f'<h3>{title}</h3><p>{escape(project["summary"])}</p>'
        f'<a href="{project_url(project)}" aria-label="View {title}">View</a></article>'
    )


def post_card(post, author):
    return (
        f'<article class="card"><a class="post-card-link" href="{post_url(post)}">'
        f'{photo("post-card")}<h3>{escape(post["title"])}</h3></a>'
        f'<p>{escape(author)}</p></article>'
    )


def project_preview(project):
    embed_path = project.get("embed_path")
    external_url = project.get("embed_url")
    if embed_path and external_url:
        raise ValueError(f'Choose one preview source for {project["slug"]}.')
    if embed_path:
        path = PurePosixPath(embed_path)
        if path.is_absolute() or ".." in path.parts or not (ROOT / "static" / path).is_file():
            raise ValueError(f"Missing or invalid local preview: {embed_path}")
        embed_url = escape(path.as_posix())
    elif external_url:
        embed_url = safe_url(external_url)
    else:
        return ""

    demo_url = project.get("demo_url")
    return render(
        "project-preview",
        heading=escape(project["title"]),
        embed_url=embed_url,
        open_label="Open full demo" if project.get("preview_label") else "Open full project",
        demo_url=safe_url(demo_url) if demo_url else embed_url,
        permissions=' allow="camera"' if embed_path and project.get("camera") is True else "",
    )


def write_pages(destination, site, projects, posts):
    def write(filename, title, description, main, body_class=""):
        html = build_page(site, projects, filename=filename, title=title, description=description,
                          main=main, body_class=body_class)
        (destination / filename).write_text(html, encoding="utf-8")

    write("index.html", "", site["intro"], render(
        "home",
        intro=escape(site["intro"]),
        random_projects=escape(json.dumps([project_url(project) for project in projects])),
    ), "home-page")

    for key, (name, summary, filename) in GROUPS.items():
        group_projects = [project for project in projects if project["group"] == key]
        rows = [
            render(
                "project-row",
                heading=escape(project["title"]),
                summary=escape(project["summary"]),
                href=project_url(project),
                media=photo("project-list", project.get("image")),
            )
            for project in group_projects
        ]
        write(filename, name, summary, render(
            "projects",
            heading=name,
            summary=escape(summary),
            hero_media=photo("project-banner", group_projects[0].get("image")),
            rows="".join(rows),
        ), "projects-page")

    for project in projects:
        name, _, group_url = GROUPS[project["group"]]
        url = project.get("url")
        related = [other for other in projects if other["slug"] != project["slug"]][:3]
        sections = "".join(
            f'<section class="prose"><h3>{escape(section["title"])}</h3>'
            f'<p>{escape(section["text"])}</p></section>'
            for section in project["sections"]
        )
        write(project_url(project), project["title"], project["summary"], render(
            "project",
            hero_media=photo("project-detail", project.get("image")),
            heading=escape(project["title"]),
            tags=escape(", ".join(project["tags"])),
            group=name,
            group_url=group_url,
            summary=escape(project["summary"]),
            source_link=(
                (f'<a class="text-link" href="#preview-heading">{escape(project["preview_label"])}</a> '
                 if project.get("preview_label") else "")
                + (f'<a class="text-link" href="{safe_url(url)}">View source</a>' if url else "")
            ),
            preview=project_preview(project),
            sections=sections,
            related="".join(project_card(other) for other in related),
        ))

    contact = [
        f'<a class="text-link" href="{safe_url(site["social"][platform])}">{label}</a>'
        for platform, (label, _, _, _) in SOCIAL_PROFILES.items()
        if site["social"].get(platform)
    ]
    write("about.html", "About", site["about_intro"], render(
        "about",
        intro=escape(site["about_intro"]),
        paragraphs=paragraphs(site["about_paragraphs"]),
        contact_intro=escape(site["contact_intro"]),
        contact_links=f'<div class="contact-links">{"".join(contact)}</div>' if contact else "",
        portrait=photo("portrait"),
    ))

    if not posts:
        write("blog.html", "Blog", "No posts yet.", render("blog-empty"))

    for index, post in enumerate(posts):
        related = [other for other in posts if other["slug"] != post["slug"]][:3]
        main = render(
            "post",
            heading=escape(post["title"]),
            summary=escape(post["summary"]),
            hero_media=photo("post-hero"),
            opening=paragraphs(post["opening"]),
            gallery=photo("post-gallery") * 2,
            closing=paragraphs(post["closing"]),
            related="".join(post_card(other, site["author"]) for other in related),
        )
        write(post_url(post), post["title"], post["summary"], main)
        if index == 0:
            write("blog.html", "Blog", post["summary"], main)


def build():
    site, projects, posts = (read_json(name) for name in ("site", "projects", "posts"))
    validate_entries(projects, "project")
    validate_entries(posts, "post")
    if {project["group"] for project in projects} != GROUPS.keys():
        raise ValueError("Add at least one project per project group.")
    if OUTPUT.is_symlink():
        raise ValueError("The dist directory must not be a symbolic link.")

    with TemporaryDirectory(prefix=".site-build-", dir=ROOT) as temp:
        destination = Path(temp) / "site"
        shutil.copytree(ROOT / "static", destination)
        write_pages(destination, site, projects, posts)
        count = len(list(destination.glob("*.html")))
        if OUTPUT.exists():
            OUTPUT.rename(Path(temp) / "previous")
        try:
            destination.rename(OUTPUT)
        except OSError:
            previous = Path(temp) / "previous"
            if previous.exists():
                previous.rename(OUTPUT)
            raise

    print(f"Built {count} HTML pages into {OUTPUT.relative_to(ROOT)}/")


if __name__ == "__main__":
    build()
