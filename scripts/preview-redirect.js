const preview = new URL("../index.html", location.href);
preview.search = location.search;
preview.searchParams.set("preview", "1");
preview.hash = location.hash;
location.replace(preview);
