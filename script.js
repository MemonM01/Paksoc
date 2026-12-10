// ============================================
// PakSoc website code
// change the links here, dont need to touch anything else for that
// ============================================

var CONFIG = {
  instagram: "https://www.instagram.com/leedsunipaksocc/",
  instaHandle: "@leedsunipaksocc",
  tiktok: "https://www.tiktok.com/@leedsunipaksoc",
  tiktokHandle: "@leedsunipaksoc",
  whatsapp: "https://chat.whatsapp.com/IwrybT08XYNFXmbubLDKS6?s=cl&p=i&ilr=0&amv=1",
  luuMembership: "https://engage.luu.org.uk/groups/WQF/pakistani/memberships",

  // last years big event
  // reel = instagram link (if u put one it shows the reel instead of the pic)
  // img = picture in the folder, or upload one from the dashboard
  highlight: {
    script: "Sham e Rang",
    title: "Our first ever ball with Zack Knight",
    body: "The society's first ball, and we did not start quietly. Zack Knight, Bom Diggy, Ya Baba, Nakhre, played it live in Leeds. Whatever we put on this year has something to live up to.",
    facts: ["First ball in PakSoc history", "Live set from Zack Knight", "Session 2025/26"],
    reel: "",
    img: "posters/shaam-e-rang.jpg"
  },

  // committee, they show up in this order on the page
  // leave name as "" if they havent been announced yet
  // posters uploaded on the dashboard replace the img here
  committee: [
    { id: "president", role: "President", name: "Zeba", img: "posters/President-Zeba.jpeg" },
    { id: "secretary", role: "Secretary", name: "Malaika", img: "posters/Secretary-Malaika.jpeg" },
    { id: "treasurer", role: "Treasurer", name: "Shiza", img: "posters/Treasurer-Shiza.jpeg" },
    { id: "events", role: "Events Officer", name: "Raees", img: "posters/Events-Raees.jpeg" },
    { id: "sponsorship", role: "Sponsorship Officer", name: "Saffah", img: "posters/Sponsorship-Saffah.jpeg" },
    { id: "sports", role: "Sports Secretary", name: "Ali", img: "posters/SportsSec-Ali.jpeg" },
    { id: "media", role: "Social Media", name: "Amaan", img: "posters/SocialMedia-Amaan.jpeg" },
    { id: "charity", role: "Photographer", name: "Shafay", img: "posters/Photographer-Shafay.jpeg" },
    { id: "intl", role: "Charity Officer", name: "Halima", img: "posters/Charity-Halima.jpeg" }
  ],

  // charity donate links. if url is empty it just says coming soon
  // can also change these from the dashboard (charity tab)
  charities: [
    { id: "palestine", country: "Palestine", org: "", url: "", blurb: "" },
    { id: "lebanon", country: "Lebanon", org: "", url: "", blurb: "" },
    { id: "pakistan", country: "Pakistan", org: "", url: "", blurb: "" }
  ]
};


// ---------- supabase stuff (database) ----------
// this key is the public one so its fine for it to be here
var SUPABASE_URL = "https://milwdirjlrzxnacidisx.supabase.co";
var SUPABASE_KEY = "sb_publishable_JC4vetSy2gDa37YEe-fvdQ_QehJJsDF";
var DASHBOARD_URL = SUPABASE_URL + "/functions/v1/dashboard-api";
var BUCKET = "paksoc-media";

var db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// gets the link for a file in storage
function getFileUrl(path) {
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// everything we load from the database goes in here
var data = {
  announcements: [],
  events: [],
  albums: [],
  photos: [],
  crew: {},
  charities: {},
  highlightImg: false,
  highlightUpdatedAt: null
};

var signedIn = false;
var passcode = ""; // only kept while page is open, not saved anywhere


// loads everything from the database
async function loadData() {
  // get all the tables at the same time so its faster
  var results = await Promise.all([
    db.from("announcements").select("*"),
    db.from("events").select("*"),
    db.from("albums").select("*"),
    db.from("photos").select("*"),
    db.from("crew_overrides").select("*"),
    db.from("charity_overrides").select("*"),
    db.from("site_flags").select("*").single()
  ]);

  data.announcements = results[0].data || [];
  data.events = results[1].data || [];
  data.albums = results[2].data || [];

  // photos
  data.photos = [];
  var photoRows = results[3].data || [];
  for (var i = 0; i < photoRows.length; i++) {
    var p = photoRows[i];
    data.photos.push({
      id: p.id,
      albumId: p.album_id,
      caption: p.caption,
      tags: p.tags,
      sample: p.sample,
      at: new Date(p.created_at).getTime(),
      src: p.external_src || null,
      storagePath: p.storage_path || null
    });
  }

  // committee changes made on the dashboard
  data.crew = {};
  var crewRows = results[4].data || [];
  for (var i = 0; i < crewRows.length; i++) {
    var c = crewRows[i];
    data.crew[c.member_id] = {
      name: c.name,
      hasImg: c.has_img,
      storagePath: c.storage_path,
      updatedAt: c.updated_at
    };
  }

  // charity changes made on the dashboard
  data.charities = {};
  var charityRows = results[5].data || [];
  for (var i = 0; i < charityRows.length; i++) {
    var c = charityRows[i];
    data.charities[c.charity_id] = { org: c.org, url: c.url, blurb: c.blurb };
  }

  var flags = results[6].data;
  if (flags) {
    data.highlightImg = flags.highlight_img;
    data.highlightUpdatedAt = flags.highlight_updated_at;
  } else {
    data.highlightImg = false;
    data.highlightUpdatedAt = null;
  }
}

// sends stuff to the dashboard api (for adding/deleting things)
// it checks the passcode on the server side
async function sendToDashboard(action, payload) {
  var response = await fetch(DASHBOARD_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_KEY,
      "Authorization": "Bearer " + SUPABASE_KEY
    },
    body: JSON.stringify({ action: action, passcode: passcode, payload: payload })
  });

  var result;
  try {
    result = await response.json();
  } catch (err) {
    result = { ok: false, error: "bad_response" };
  }

  if (!response.ok || !result.ok) {
    throw new Error(result.message || result.error || "Request failed");
  }
  return result.data;
}


// ---------- little helper functions ----------

// stops people putting html in text boxes (found this on stackoverflow)
function escapeHtml(text) {
  if (text == null) {
    return "";
  }
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// little icons, just normal text symbols
var SPARK_ICON = '<span class="spark">✦</span>';
var ARROW_ICON = '<span class="arrow">→</span>';
var HEART_ICON = "♥";

// turns 2026-10-05 into 5 Oct 2026
function niceDate(dateText) {
  if (!dateText) {
    return "";
  }
  var d = new Date(dateText + "T00:00");
  if (isNaN(d)) {
    return dateText;
  }
  return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
}

// gets the first letters of someones name e.g. "Ali Khan" -> "AK"
function getInitials(role, name) {
  var text = (name || role || "").trim();
  var words = text.split(/\s+/);
  var letters = "";
  for (var i = 0; i < words.length && i < 2; i++) {
    if (words[i]) {
      letters += words[i][0];
    }
  }
  if (letters == "") {
    return "★";
  }
  return letters.toUpperCase();
}

// makes things fade in when you scroll to them
var observer = new IntersectionObserver(function (entries) {
  for (var i = 0; i < entries.length; i++) {
    if (entries[i].isIntersecting) {
      entries[i].target.classList.add("in");
      observer.unobserve(entries[i].target);
    }
  }
}, { threshold: 0.14, rootMargin: "0px 0px -40px" });

function watchForFadeIn(selector) {
  var things = document.querySelectorAll(selector);
  for (var i = 0; i < things.length; i++) {
    observer.observe(things[i]);
  }
}


// ---------- announcements ----------

function showAnnouncements() {
  var list = data.announcements.slice();

  // pinned ones go first, then newest first
  list.sort(function (a, b) {
    if (a.pinned && !b.pinned) return -1;
    if (b.pinned && !a.pinned) return 1;
    return (b.date || "").localeCompare(a.date || "");
  });

  var count = document.getElementById("cAnn");
  if (list.length == 0) {
    count.textContent = "none yet";
  } else if (list.length == 1) {
    count.textContent = "1 post";
  } else {
    count.textContent = list.length + " posts";
  }

  var box = document.getElementById("announceList");
  if (list.length == 0) {
    box.innerHTML = '<div class="empty"><b>Nothing announced yet.</b>Committee post here first — check the Instagram in the meantime.</div>';
    return;
  }

  var html = "";
  for (var i = 0; i < list.length; i++) {
    var a = list[i];
    html += '<article class="note ' + (a.pinned ? "note--pin" : "") + '">';
    html += '<div class="note__top">';
    if (a.pinned) {
      html += '<span class="chip">Pinned</span>';
    }
    if (a.sample) {
      html += '<span class="chip chip--sample">Sample</span>';
    }
    html += '<span class="note__date">' + escapeHtml(niceDate(a.date)) + "</span>";
    html += "</div>";
    html += "<h3>" + escapeHtml(a.title) + "</h3>";
    html += "<p>" + escapeHtml(a.body) + "</p>";
    html += "</article>";
  }
  box.innerHTML = html;
}


// ---------- events ----------

function showEvents() {
  var today = new Date().toISOString().slice(0, 10);

  // only show events that havent happend yet
  var list = [];
  for (var i = 0; i < data.events.length; i++) {
    var e = data.events[i];
    if (!e.date || e.date >= today) {
      list.push(e);
    }
  }
  // soonest first
  list.sort(function (a, b) {
    return (a.date || "").localeCompare(b.date || "");
  });

  var count = document.getElementById("cEv");
  if (list.length == 0) {
    count.textContent = "none yet";
  } else if (list.length == 1) {
    count.textContent = "1 event";
  } else {
    count.textContent = list.length + " events";
  }

  var box = document.getElementById("eventList");
  if (list.length == 0) {
    box.innerHTML = '<div class="empty"><b>No events in the diary.</b>The next one usually goes up a fortnight before.</div>';
    return;
  }

  var html = "";
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    var month = "TBC";
    var day = "?";
    if (e.date) {
      var d = new Date(e.date + "T00:00");
      month = MONTHS[d.getMonth()];
      day = d.getDate();
    }

    html += '<article class="ev">';
    html += '<div class="ev__cal"><b>' + month + "</b><i>" + day + "</i></div>";
    html += '<div class="ev__body">';
    html += "<h3>" + escapeHtml(e.title) + " " + (e.sample ? '<span class="chip chip--sample">Sample</span>' : "") + "</h3>";
    html += '<div class="ev__meta">';
    if (e.time) {
      html += "<span>" + escapeHtml(e.time) + "</span>";
    }
    if (e.place) {
      html += "<span>" + escapeHtml(e.place) + "</span>";
    }
    html += "</div>";
    if (e.body) {
      html += "<p>" + escapeHtml(e.body) + "</p>";
    }
    html += "</div></article>";
  }
  box.innerHTML = html;
}


// ---------- last year section ----------

var instagramLoading = false;

// loads instagrams embed script so the reel actualy plays
function loadInstagram() {
  if (window.instgrm) {
    window.instgrm.Embeds.process();
    return;
  }
  if (instagramLoading) {
    return;
  }
  instagramLoading = true;
  var script = document.createElement("script");
  script.src = "https://www.instagram.com/embed.js";
  script.async = true;
  script.onload = function () {
    instagramLoading = false;
    if (window.instgrm) {
      window.instgrm.Embeds.process();
    }
  };
  document.head.appendChild(script);
}

function showHighlight() {
  var h = CONFIG.highlight || {};
  document.getElementById("hlScript").textContent = h.script || "";
  document.getElementById("hlPhScript").textContent = h.script || "";
  document.getElementById("hlTitle").textContent = h.title || "";
  document.getElementById("hlBody").textContent = h.body || "";

  var facts = h.facts || [];
  var factsHtml = "";
  for (var i = 0; i < facts.length; i++) {
    factsHtml += "<li>" + SPARK_ICON + escapeHtml(facts[i]) + "</li>";
  }
  document.getElementById("hlFacts").innerHTML = factsHtml;

  var frame = document.getElementById("hlFrame");

  // if theres a reel use that
  if (h.reel) {
    frame.classList.add("has-reel");
    frame.innerHTML =
      '<blockquote class="instagram-media" data-instgrm-permalink="' + escapeHtml(h.reel) + '" data-instgrm-version="14" style="margin:0;width:100%;background:#fff;border-radius:14px;min-height:420px;">' +
      '<a href="' + escapeHtml(h.reel) + '" target="_blank" rel="noopener" style="display:block;padding:44px 16px;text-align:center;color:#3897f0;font-family:sans-serif;font-size:14px;text-decoration:none;">View this reel on Instagram</a>' +
      "</blockquote>";
    loadInstagram();
    return;
  }

  // otherwise use a picture
  var src = h.img || null;
  if (!src && data.highlightImg) {
    src = getFileUrl("highlight/highlight.jpg") + "?v=" + data.highlightUpdatedAt;
  }
  if (!src) {
    return;
  }

  var img = new Image();
  img.alt = (h.script || "Event") + " — " + (h.title || "");
  img.onload = function () {
    var placeholder = frame.querySelector(".hl__ph");
    if (placeholder) {
      placeholder.remove();
    }
    frame.prepend(img);
  };
  img.src = src;
}


// ---------- committee ----------

// uploaded poster wins, otherwise the one in the posters folder
function getPoster(member) {
  var saved = data.crew[member.id] || {};
  if (saved.hasImg && saved.storagePath) {
    return getFileUrl(saved.storagePath) + "?v=" + saved.updatedAt;
  }
  return member.img || null;
}

function showCommittee() {
  var box = document.getElementById("crew");
  var html = "";

  for (var i = 0; i < CONFIG.committee.length; i++) {
    var m = CONFIG.committee[i];
    var saved = data.crew[m.id] || {};
    var name = saved.name || m.name;

    html += '<article class="member rv" data-d="' + (i % 4) + '">';
    html += '<div class="poster" data-m="' + m.id + '">';
    html += '<div class="poster__ph">' + SPARK_ICON + '<span class="ini">' + escapeHtml(getInitials(m.role, name)) + "</span><small>Poster coming soon</small></div>";
    html += "</div>";
    html += '<div><span class="member__role">' + escapeHtml(m.role) + "</span>";
    if (name) {
      html += "<h3>" + escapeHtml(name) + "</h3>";
    } else {
      html += '<h3 class="tbc">To be announced</h3>';
    }
    html += "</div></article>";
  }
  box.innerHTML = html;

  // now put the posters in
  for (var i = 0; i < CONFIG.committee.length; i++) {
    loadPoster(box, CONFIG.committee[i]);
  }

  watchForFadeIn("#crew .rv");
}

function loadPoster(box, member) {
  var frame = box.querySelector('[data-m="' + member.id + '"]');
  if (!frame) {
    return;
  }
  var src = getPoster(member);
  if (!src) {
    return;
  }
  var saved = data.crew[member.id] || {};
  var img = new Image();
  img.alt = (saved.name || member.name || member.role) + " — " + member.role;
  img.onload = function () {
    var placeholder = frame.querySelector(".poster__ph");
    if (placeholder) {
      placeholder.remove();
    }
    frame.prepend(img);
  };
  img.src = src;
}


// ---------- charity ----------

function showCharities() {
  var box = document.getElementById("charityLinks");
  if (!box) {
    return;
  }

  var html = "";
  for (var i = 0; i < CONFIG.charities.length; i++) {
    var c = CONFIG.charities[i];
    var saved = data.charities[c.id] || {};
    var org = (saved.org || c.org || "").trim();
    var url = (saved.url || c.url || "").trim();
    var blurb = (saved.blurb || c.blurb || "").trim();

    if (url) {
      html += '<a class="link rv" data-d="' + i + '" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">';
    } else {
      // no link yet so make it not clickable
      html += '<a class="link rv is-soon" data-d="' + i + '" href="#" tabindex="-1" aria-disabled="true">';
    }
    html += '<span class="link__ico">' + HEART_ICON + "</span>";
    html += "<h3>" + escapeHtml(c.country) + "</h3>";
    html += '<span class="link__handle">' + (org ? escapeHtml(org) : "Charity to be confirmed") + "</span>";
    if (blurb) {
      html += "<p>" + escapeHtml(blurb) + "</p>";
    } else {
      html += "<p>The committee is finalising a vetted charity for " + escapeHtml(c.country) + ". Check back soon.</p>";
    }
    if (url) {
      html += '<span class="link__go">Donate ' + ARROW_ICON + "</span>";
    } else {
      html += '<span class="link__go">Coming soon </span>';
    }
    html += "</a>";
  }
  box.innerHTML = html;

  watchForFadeIn("#charityLinks .rv");
}


// ---------- photo gallery ----------

var currentAlbum = "all";
var shownPhotos = []; // the photos currently on screen (used by the popup)

function getPhotoUrl(photo) {
  if (photo.src) {
    return photo.src;
  }
  if (photo.storagePath) {
    return getFileUrl(photo.storagePath);
  }
  return null;
}

function getAlbumName(albumId) {
  for (var i = 0; i < data.albums.length; i++) {
    if (data.albums[i].id == albumId) {
      return data.albums[i].name;
    }
  }
  return "";
}

function showAlbumTabs() {
  // newest album first
  var albums = data.albums.slice();
  albums.sort(function (a, b) {
    return (b.date || "").localeCompare(a.date || "");
  });

  var html = '<button class="tab ' + (currentAlbum == "all" ? "is-on" : "") + '" data-alb="all">All photos</button>';
  for (var i = 0; i < albums.length; i++) {
    var a = albums[i];
    html += '<button class="tab ' + (currentAlbum == a.id ? "is-on" : "") + '" data-alb="' + a.id + '">' + escapeHtml(a.name) + "</button>";
  }
  document.getElementById("albumTabs").innerHTML = html;

  var buttons = document.querySelectorAll("#albumTabs .tab");
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener("click", function () {
      currentAlbum = this.dataset.alb;
      document.getElementById("search").value = "";
      showAlbumTabs();
      showPhotos();
    });
  }
}

function showPhotos() {
  var search = document.getElementById("search").value.trim().toLowerCase();

  // newest photos first
  var list = data.photos.slice();
  list.sort(function (a, b) {
    return (b.at || 0) - (a.at || 0);
  });

  if (search) {
    // search tags, caption and album name
    var found = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var tags = p.tags || [];
      var match = false;
      for (var j = 0; j < tags.length; j++) {
        if (tags[j].toLowerCase().includes(search)) {
          match = true;
        }
      }
      if ((p.caption || "").toLowerCase().includes(search)) {
        match = true;
      }
      if (getAlbumName(p.albumId).toLowerCase().includes(search)) {
        match = true;
      }
      if (match) {
        found.push(p);
      }
    }
    list = found;
  } else if (currentAlbum != "all") {
    var inAlbum = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].albumId == currentAlbum) {
        inAlbum.push(list[i]);
      }
    }
    list = inAlbum;
  }

  shownPhotos = list;
  document.getElementById("cPhotos").textContent = data.photos.length + " photos · " + data.albums.length + " albums";

  var grid = document.getElementById("photoGrid");

  if (list.length == 0) {
    grid.style.display = "block";
    if (search) {
      grid.innerHTML = '<div class="empty"><b>Nothing tagged “' + escapeHtml(search) + '”.</b>Try a first name, or ask committee to tag you — message the group chat.</div>';
    } else {
      grid.innerHTML = '<div class="empty"><b>No photos up yet.</b>They go up within a week of each event.</div>';
    }
    return;
  }

  grid.style.display = "grid";
  var html = "";
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    var label = (p.tags || []).join(" · ") || p.caption || "";
    html += '<figure class="tile" data-i="' + i + '" tabindex="0" role="button" aria-label="Open photo">';
    html += '<span class="tile__ph">loading…</span>';
    html += '<figcaption class="tile__tags">' + escapeHtml(label) + "</figcaption>";
    html += "</figure>";
  }
  grid.innerHTML = html;

  var tiles = grid.querySelectorAll(".tile");
  for (var i = 0; i < tiles.length; i++) {
    loadPhoto(tiles[i], list[i]);

    tiles[i].addEventListener("click", function () {
      openPhoto(Number(this.dataset.i));
    });
    // so it works with keyboard too
    tiles[i].addEventListener("keydown", function (e) {
      if (e.key == "Enter" || e.key == " ") {
        e.preventDefault();
        openPhoto(Number(this.dataset.i));
      }
    });
  }
}

function loadPhoto(tile, photo) {
  var src = getPhotoUrl(photo);
  var placeholder = tile.querySelector(".tile__ph");
  if (!src) {
    if (placeholder) {
      placeholder.textContent = "unavailable";
    }
    return;
  }
  var img = new Image();
  img.src = src;
  img.alt = (photo.tags || []).join(", ") || "PakSoc photo";
  img.onload = function () {
    if (placeholder) {
      placeholder.remove();
    }
    tile.prepend(img);
  };
}

document.getElementById("search").addEventListener("input", function () {
  currentAlbum = "all";
  showAlbumTabs();
  showPhotos();
});


// ---------- photo popup (lightbox) ----------

var popupIndex = 0;

function openPhoto(index) {
  if (shownPhotos.length == 0) {
    return;
  }
  // wraps round if u go past the end
  popupIndex = (index + shownPhotos.length) % shownPhotos.length;

  var p = shownPhotos[popupIndex];
  var src = getPhotoUrl(p);
  var albumName = getAlbumName(p.albumId);
  var tags = p.tags || [];

  document.getElementById("lbImg").src = src || "";
  document.getElementById("lbImg").alt = tags.join(", ") || "PakSoc photo";
  document.getElementById("lbTitle").textContent = albumName || p.caption || "PakSoc";
  if (tags.length > 0) {
    document.getElementById("lbTags").textContent = "Tagged: " + tags.join(", ");
  } else {
    document.getElementById("lbTags").textContent = "";
  }
  document.getElementById("lbDl").href = src || "#";
  document.getElementById("lb").classList.add("is-on");
}

function closePhoto() {
  document.getElementById("lb").classList.remove("is-on");
}

document.getElementById("lbX").addEventListener("click", closePhoto);
document.getElementById("lbP").addEventListener("click", function () {
  openPhoto(popupIndex - 1);
});
document.getElementById("lbN").addEventListener("click", function () {
  openPhoto(popupIndex + 1);
});
// clicking the dark bit around the photo closes it
document.getElementById("lb").addEventListener("click", function (e) {
  if (e.target.id == "lb") {
    closePhoto();
  }
});
// arrow keys + escape
document.addEventListener("keydown", function (e) {
  if (!document.getElementById("lb").classList.contains("is-on")) {
    return;
  }
  if (e.key == "Escape") {
    closePhoto();
  }
  if (e.key == "ArrowLeft") {
    openPhoto(popupIndex - 1);
  }
  if (e.key == "ArrowRight") {
    openPhoto(popupIndex + 1);
  }
});


// ============================================
// COMMITTEE DASHBOARD
// ============================================

function openModal(id) {
  document.getElementById(id).classList.add("is-on");
  document.body.style.overflow = "hidden"; // stop the page scrolling behind it
}

function closeModal(modal) {
  modal.classList.remove("is-on");
  document.body.style.overflow = "";
}

// all the X buttons
var closeButtons = document.querySelectorAll("[data-close]");
for (var i = 0; i < closeButtons.length; i++) {
  closeButtons[i].addEventListener("click", function () {
    closeModal(this.closest(".modal"));
  });
}

// click outside the box to close
var modals = document.querySelectorAll(".modal");
for (var i = 0; i < modals.length; i++) {
  modals[i].addEventListener("click", function (e) {
    if (e.target == this) {
      closeModal(this);
    }
  });
}

function signInClicked(e) {
  if (e) {
    e.preventDefault();
  }
  if (signedIn) {
    openDashboard();
  } else {
    openModal("signinModal");
  }
}

document.getElementById("navSignin").addEventListener("click", signInClicked);
document.getElementById("footSignin").addEventListener("click", signInClicked);
document.getElementById("openDash").addEventListener("click", function () {
  openDashboard();
});

function showSigninError() {
  document.getElementById("siErr").classList.add("is-on");
  document.getElementById("f-pass").classList.add("err");
}

document.getElementById("doSignin").addEventListener("click", async function () {
  var typed = document.getElementById("passcode").value.trim();
  if (!typed) {
    showSigninError();
    return;
  }

  var oldPasscode = passcode;
  passcode = typed;

  try {
    // ask the server if the passcode is right
    await sendToDashboard("verify_passcode", {});
    signedIn = true;
    document.getElementById("siErr").classList.remove("is-on");
    document.getElementById("passcode").value = "";
    closeModal(document.getElementById("signinModal"));
    document.getElementById("signedInPill").classList.add("is-on");
    openDashboard();
  } catch (err) {
    // wrong passcode
    passcode = oldPasscode;
    showSigninError();
  }
});

// press enter to sign in
document.getElementById("passcode").addEventListener("keydown", function (e) {
  if (e.key == "Enter") {
    document.getElementById("doSignin").click();
  }
});
document.getElementById("passcode").addEventListener("input", function () {
  document.getElementById("f-pass").classList.remove("err");
});

document.getElementById("signOut").addEventListener("click", function () {
  signedIn = false;
  passcode = "";
  document.getElementById("signedInPill").classList.remove("is-on");
  closeModal(document.getElementById("dashModal"));
});

function openDashboard() {
  showDashboard();
  openModal("dashModal");
}

// tabs at the top of the dashboard
var dashTabs = document.querySelectorAll(".tabs button");
for (var i = 0; i < dashTabs.length; i++) {
  dashTabs[i].addEventListener("click", function () {
    var allTabs = document.querySelectorAll(".tabs button");
    for (var j = 0; j < allTabs.length; j++) {
      allTabs[j].classList.remove("is-on");
    }
    var allPanes = document.querySelectorAll(".pane");
    for (var j = 0; j < allPanes.length; j++) {
      allPanes[j].classList.remove("is-on");
    }
    this.classList.add("is-on");
    document.getElementById(this.dataset.pane).classList.add("is-on");
  });
}

// green message that pops up then goes away
var messageTimer = null;
function showMessage(text) {
  var box = document.getElementById("okMsg");
  box.textContent = text;
  box.classList.add("is-on");
  clearTimeout(messageTimer);
  messageTimer = setTimeout(function () {
    box.classList.remove("is-on");
  }, 3200);
}

// reload everything after a change so the page is up to date
async function refreshEverything() {
  await loadData();
  showAnnouncements();
  showEvents();
  showHighlight();
  showCommittee();
  showCharities();
  showAlbumTabs();
  showPhotos();
  showDashboard();
}

var NOTHING_STYLE = 'style="font-size:.9rem;color:var(--muted-2)"';

function showDashboard() {
  // announcements list
  var html = "";
  for (var i = 0; i < data.announcements.length; i++) {
    var a = data.announcements[i];
    html += '<div class="mini__row"><span>' + escapeHtml(a.title) + "</span><small>" + escapeHtml(niceDate(a.date)) + '</small><button class="del" data-del="ann" data-id="' + a.id + '">Delete</button></div>';
  }
  if (html == "") {
    html = "<p " + NOTHING_STYLE + ">Nothing posted yet.</p>";
  }
  document.getElementById("annAdmin").innerHTML = html;

  // events list
  html = "";
  for (var i = 0; i < data.events.length; i++) {
    var e = data.events[i];
    html += '<div class="mini__row"><span>' + escapeHtml(e.title) + "</span><small>" + escapeHtml(niceDate(e.date)) + '</small><button class="del" data-del="ev" data-id="' + e.id + '">Delete</button></div>';
  }
  if (html == "") {
    html = "<p " + NOTHING_STYLE + ">No events scheduled.</p>";
  }
  document.getElementById("evAdmin").innerHTML = html;

  // albums list + the dropdown for uploading
  html = "";
  var options = "";
  for (var i = 0; i < data.albums.length; i++) {
    var album = data.albums[i];
    var count = 0;
    for (var j = 0; j < data.photos.length; j++) {
      if (data.photos[j].albumId == album.id) {
        count++;
      }
    }
    var photoWord = count == 1 ? "photo" : "photos";
    html += '<div class="mini__row"><span>' + escapeHtml(album.name) + "</span><small>" + count + " " + photoWord + '</small><button class="del" data-del="alb" data-id="' + album.id + '">Delete</button></div>';
    options += '<option value="' + album.id + '">' + escapeHtml(album.name) + "</option>";
  }
  if (html == "") {
    html = "<p " + NOTHING_STYLE + ">Create an album before uploading.</p>";
    options = '<option value="">Create an album first</option>';
  }
  document.getElementById("albAdmin").innerHTML = html;
  document.getElementById("upAlbum").innerHTML = options;

  // committee dropdown + list
  var crewOptions = "";
  html = "";
  for (var i = 0; i < CONFIG.committee.length; i++) {
    var m = CONFIG.committee[i];
    var saved = data.crew[m.id] || {};
    var name = saved.name || m.name;
    crewOptions += '<option value="' + m.id + '">' + escapeHtml(m.role) + "</option>";

    html += '<div class="mini__row"><span>' + escapeHtml(m.role) + (name ? " — " + escapeHtml(name) : "") + "</span>";
    html += "<small>" + (saved.hasImg || m.img ? "poster added" : "no poster") + "</small>";
    if (saved.hasImg) {
      html += '<button class="del" data-del="crew" data-id="' + m.id + '">Remove</button>';
    }
    html += "</div>";
  }
  document.getElementById("crewWho").innerHTML = crewOptions;
  document.getElementById("crewAdmin").innerHTML = html;
  fillCrewName();
  showCharityForms();

  // all the delete buttons
  var deleteButtons = document.querySelectorAll("[data-del]");
  for (var i = 0; i < deleteButtons.length; i++) {
    deleteButtons[i].addEventListener("click", deleteClicked);
  }
}

async function deleteClicked() {
  var type = this.dataset.del;
  var id = this.dataset.id;

  if (type == "ann") {
    await sendToDashboard("delete_announcement", { id: id });
  }
  if (type == "ev") {
    await sendToDashboard("delete_event", { id: id });
  }
  if (type == "crew") {
    await sendToDashboard("remove_crew_poster", { memberId: id });
  }
  if (type == "alb") {
    if (!confirm("Delete this album and its photos? This can't be undone.")) {
      return;
    }
    await sendToDashboard("delete_album", { id: id });
    if (currentAlbum == id) {
      currentAlbum = "all";
    }
  }
  await refreshEverything();
}

// puts the persons name in the box when u pick them from the dropdown
function fillCrewName() {
  var id = document.getElementById("crewWho").value;
  var member = {};
  for (var i = 0; i < CONFIG.committee.length; i++) {
    if (CONFIG.committee[i].id == id) {
      member = CONFIG.committee[i];
    }
  }
  var saved = data.crew[id] || {};
  document.getElementById("crewName").value = saved.name || member.name || "";
}

document.getElementById("crewWho").addEventListener("change", fillCrewName);

document.getElementById("crewName").addEventListener("change", async function () {
  var id = document.getElementById("crewWho").value;
  var name = document.getElementById("crewName").value.trim();
  await sendToDashboard("set_crew_name", { memberId: id, name: name });
  await refreshEverything();
  showMessage("Name updated.");
});

function showCharityForms() {
  var box = document.getElementById("charAdminForms");
  if (!box) {
    return;
  }

  var html = "";
  for (var i = 0; i < CONFIG.charities.length; i++) {
    var c = CONFIG.charities[i];
    var saved = data.charities[c.id] || {};
    html += '<div class="mini">';
    html += "<h4>" + escapeHtml(c.country) + "</h4>";
    html += '<div class="field"><label for="char_org_' + c.id + '">Charity name</label>';
    html += '<input id="char_org_' + c.id + '" data-char="org" data-cid="' + c.id + '" value="' + escapeHtml(saved.org || c.org || "") + '" placeholder="e.g. Islamic Relief UK"></div>';
    html += '<div class="field"><label for="char_url_' + c.id + '">Donation link</label>';
    html += '<input id="char_url_' + c.id + '" data-char="url" data-cid="' + c.id + '" value="' + escapeHtml(saved.url || c.url || "") + '" placeholder="https://..."></div>';
    html += '<div class="field"><label for="char_blurb_' + c.id + '">Short description</label>';
    html += '<textarea id="char_blurb_' + c.id + '" data-char="blurb" data-cid="' + c.id + '" placeholder="One line on where the money goes.">' + escapeHtml(saved.blurb || c.blurb || "") + "</textarea></div>";
    html += "</div>";
  }
  box.innerHTML = html;

  // save when a box is changed
  var inputs = document.querySelectorAll("#charAdminForms [data-char]");
  for (var i = 0; i < inputs.length; i++) {
    inputs[i].addEventListener("change", async function () {
      await sendToDashboard("set_charity_field", {
        charityId: this.dataset.cid,
        field: this.dataset.char,
        value: this.value.trim()
      });
      await loadData();
      showCharities();
      showMessage("Charity link updated.");
    });
  }
}


// ---------- adding announcements / events / albums ----------

document.getElementById("addAnn").addEventListener("click", async function () {
  var title = document.getElementById("aTitle").value.trim();
  var body = document.getElementById("aBody").value.trim();
  var pinned = document.getElementById("aPin").checked;
  if (!title) {
    document.getElementById("aTitle").focus();
    return;
  }

  var today = new Date().toISOString().slice(0, 10);
  await sendToDashboard("post_announcement", { title: title, body: body, date: today, pinned: pinned });

  // clear the form
  document.getElementById("aTitle").value = "";
  document.getElementById("aBody").value = "";
  document.getElementById("aPin").checked = false;

  await refreshEverything();
  showMessage("Announcement posted — it's live on the page.");
});

document.getElementById("addEv").addEventListener("click", async function () {
  var title = document.getElementById("eTitle").value.trim();
  if (!title) {
    document.getElementById("eTitle").focus();
    return;
  }

  await sendToDashboard("add_event", {
    title: title,
    date: document.getElementById("eDate").value,
    time: document.getElementById("eTime").value.trim(),
    place: document.getElementById("ePlace").value.trim(),
    body: document.getElementById("eBody").value.trim()
  });

  document.getElementById("eTitle").value = "";
  document.getElementById("eDate").value = "";
  document.getElementById("eTime").value = "";
  document.getElementById("ePlace").value = "";
  document.getElementById("eBody").value = "";

  await refreshEverything();
  showMessage("Event added to the diary.");
});

document.getElementById("addAlb").addEventListener("click", async function () {
  var name = document.getElementById("albName").value.trim();
  if (!name) {
    document.getElementById("albName").focus();
    return;
  }

  await sendToDashboard("create_album", { name: name, date: document.getElementById("albDate").value });

  document.getElementById("albName").value = "";
  document.getElementById("albDate").value = "";

  await refreshEverything();
  showMessage("Album created — now upload into it.");
});


// ---------- uploading pictures ----------

// makes pictures smaller before uploading so they dont take ages
function shrinkImage(file, maxSize, quality) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    var url = URL.createObjectURL(file);

    img.onload = function () {
      var scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

async function uploadPhotos(files) {
  var albumId = document.getElementById("upAlbum").value;
  if (!albumId) {
    showMessage("Create an album first, then upload into it.");
    return;
  }

  // tags are split by commas
  var tags = [];
  var tagParts = document.getElementById("upTags").value.split(",");
  for (var i = 0; i < tagParts.length; i++) {
    if (tagParts[i].trim()) {
      tags.push(tagParts[i].trim());
    }
  }

  // only images
  var images = [];
  for (var i = 0; i < files.length; i++) {
    if (files[i].type.startsWith("image/")) {
      images.push(files[i]);
    }
  }
  if (images.length == 0) {
    return;
  }

  var bar = document.getElementById("upBar");
  var barFill = bar.querySelector("i");
  bar.classList.add("is-on");

  var done = 0;
  var failed = 0;
  for (var i = 0; i < images.length; i++) {
    try {
      var picture = await shrinkImage(images[i], 1400, 0.72);
      await sendToDashboard("upload_photo", { albumId: albumId, tags: tags, caption: "", dataUrl: picture });
    } catch (err) {
      failed++;
    }
    done++;
    barFill.style.width = Math.round(done / images.length * 100) + "%";
  }

  await refreshEverything();

  setTimeout(function () {
    bar.classList.remove("is-on");
    barFill.style.width = "0";
  }, 700);

  var worked = done - failed;
  var message = worked + (worked == 1 ? " photo" : " photos") + " added";
  if (failed > 0) {
    message += ", " + failed + " couldn't be read";
  }
  showMessage(message + ".");
  document.getElementById("upTags").value = "";
}

async function uploadPoster(file) {
  if (!file || !file.type.startsWith("image/")) {
    return;
  }
  var id = document.getElementById("crewWho").value;
  try {
    var picture = await shrinkImage(file, 1200, 0.78);
    await sendToDashboard("upload_crew_poster", {
      memberId: id,
      name: document.getElementById("crewName").value.trim(),
      dataUrl: picture
    });
    await refreshEverything();
    showMessage("Poster added to the committee page.");
  } catch (err) {
    showMessage("That image couldn't be read — try a JPG or PNG.");
  }
}

async function uploadHighlight(file) {
  if (!file || !file.type.startsWith("image/")) {
    return;
  }
  try {
    var picture = await shrinkImage(file, 1400, 0.78);
    await sendToDashboard("upload_highlight", { dataUrl: picture });
    await refreshEverything();
    showMessage("Highlight photo added.");
  } catch (err) {
    showMessage("That image couldn't be read — try a JPG or PNG.");
  }
}

// lets you drag files onto a box
function makeDropZone(zone, whenDropped) {
  zone.addEventListener("dragenter", function (e) {
    e.preventDefault();
    zone.classList.add("is-over");
  });
  zone.addEventListener("dragover", function (e) {
    e.preventDefault();
    zone.classList.add("is-over");
  });
  zone.addEventListener("dragleave", function (e) {
    e.preventDefault();
    zone.classList.remove("is-over");
  });
  zone.addEventListener("drop", function (e) {
    e.preventDefault();
    zone.classList.remove("is-over");
    whenDropped(e.dataTransfer.files);
  });
}

// photos (can do lots at once)
document.getElementById("upFiles").addEventListener("change", function (e) {
  uploadPhotos(e.target.files);
});
makeDropZone(document.getElementById("drop"), function (files) {
  uploadPhotos(files);
});

// last year highlight pic (just one)
document.getElementById("hlFile").addEventListener("change", function (e) {
  uploadHighlight(e.target.files[0]);
});
makeDropZone(document.getElementById("hlDrop"), function (files) {
  uploadHighlight(files[0]);
});

// committee posters (just one)
document.getElementById("crewFile").addEventListener("change", function (e) {
  uploadPoster(e.target.files[0]);
});
makeDropZone(document.getElementById("crewDrop"), function (files) {
  uploadPoster(files[0]);
});


// ---------- settings ----------

document.getElementById("savePass").addEventListener("click", async function () {
  var newPasscode = document.getElementById("newPass").value.trim();
  if (newPasscode.length < 4) {
    showMessage("Use at least four characters.");
    return;
  }
  await sendToDashboard("change_passcode", { newPasscode: newPasscode });
  passcode = newPasscode;
  document.getElementById("newPass").value = "";
  showMessage("Passcode changed. Share it in the committee chat.");
});

document.getElementById("clearSamples").addEventListener("click", async function () {
  if (!confirm("Remove all sample posts, events and photos?")) {
    return;
  }
  await sendToDashboard("clear_samples", {});
  currentAlbum = "all";
  await refreshEverything();
  showMessage("Sample content cleared.");
});


// ---------- menu + links ----------

document.getElementById("year").textContent = new Date().getFullYear();

// burger menu on phones
var burger = document.getElementById("burger");
var nav = document.getElementById("nav");

burger.addEventListener("click", function () {
  var isOpen = nav.classList.toggle("is-open");
  burger.setAttribute("aria-expanded", isOpen);
});
// close the menu when u click a link
nav.addEventListener("click", function (e) {
  if (e.target.tagName == "A") {
    nav.classList.remove("is-open");
    burger.setAttribute("aria-expanded", false);
  }
});

function setLinks() {
  document.getElementById("lnkIG").href = CONFIG.instagram;
  document.getElementById("hIG").textContent = CONFIG.instaHandle;
  document.getElementById("lnkTT").href = CONFIG.tiktok;
  document.getElementById("hTT").textContent = CONFIG.tiktokHandle;
  document.getElementById("lnkWA").href = CONFIG.whatsapp;
  document.getElementById("lnkLUU").href = CONFIG.luuMembership;

  // the two "join the group chat" buttons
  var chatButtons = [document.getElementById("heroWA"), document.getElementById("headerWA")];
  for (var i = 0; i < chatButtons.length; i++) {
    chatButtons[i].href = CONFIG.whatsapp;
    chatButtons[i].target = "_blank";
    chatButtons[i].rel = "noopener";
  }
}


// ---------- start everything when the page loads ----------

async function start() {
  setLinks();
  try {
    await loadData();
  } catch (err) {
    console.error("Could not load site content", err);
  }
  showAnnouncements();
  showEvents();
  showHighlight();
  showCommittee();
  showCharities();
  showAlbumTabs();
  showPhotos();
  watchForFadeIn(".rv");
}

start();
