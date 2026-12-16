(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var data = window.GALLERY || { categories: {}, photos: [] };
  var categories = data.categories;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function scrollToId(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "start" });
  }

  function addSwipe(el, onLeft, onRight) {
    var startX = 0, startY = 0, tracking = false;
    el.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (!tracking) return;
      tracking = false;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) onLeft(); else onRight();
      }
    }, { passive: true });
  }

  /* Header */
  var header = $("#siteHeader");
  function onScroll() {
    header.classList.toggle("is-scrolled", window.scrollY > 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Category links in dropdown and mobile menu */
  $all("[data-category-links]").forEach(function (list) {
    Object.keys(categories).forEach(function (key) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = "#gallery";
      a.textContent = categories[key];
      a.dataset.filter = key;
      li.appendChild(a);
      list.appendChild(li);
    });
  });

  /* Mobile menu */
  var menu = $("#mobileMenu");
  var toggle = $("#menuToggle");
  function openMenu() {
    menu.hidden = false;
    document.body.classList.add("menu-open");
    toggle.setAttribute("aria-expanded", "true");
    $(".menu-close", menu).focus();
  }
  function closeMenu(returnFocus) {
    menu.hidden = true;
    document.body.classList.remove("menu-open");
    toggle.setAttribute("aria-expanded", "false");
    if (returnFocus) toggle.focus();
  }
  toggle.addEventListener("click", openMenu);
  $("[data-menu-close]", menu).addEventListener("click", function () { closeMenu(true); });
  menu.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeMenu(true);
  });

  document.addEventListener("click", function (e) {
    var link = e.target.closest("a[href^='#']");
    if (!link) return;
    var id = link.getAttribute("href").slice(1);
    if (!id) return;
    e.preventDefault();
    if (!menu.hidden) closeMenu(false);
    if (link.dataset.filter) setFilter(link.dataset.filter);
    scrollToId(id);
    history.replaceState(null, "", "#" + id);
  });

  /* Hero */
  var slides = $all(".hero-slide");
  var dotsWrap = $(".hero-dots");
  var heroTitle = $("#heroTitle");
  var heroText = $("#heroText");
  var current = 0;
  var timer = null;

  slides.forEach(function (slide, i) {
    var dot = document.createElement("button");
    dot.type = "button";
    dot.className = "hero-dot";
    dot.setAttribute("role", "tab");
    dot.setAttribute("aria-label", "Slide " + (i + 1));
    dot.setAttribute("aria-selected", i === 0 ? "true" : "false");
    dot.addEventListener("click", function () { goTo(i); restart(); });
    dotsWrap.appendChild(dot);
  });
  var dots = $all(".hero-dot");

  function goTo(i) {
    current = (i + slides.length) % slides.length;
    slides.forEach(function (s, k) { s.classList.toggle("is-active", k === current); });
    dots.forEach(function (d, k) { d.setAttribute("aria-selected", k === current ? "true" : "false"); });
    var img = $("img", slides[current]);
    if (img.loading === "lazy") img.loading = "eager";
    heroTitle.textContent = slides[current].dataset.title;
    heroText.textContent = slides[current].dataset.text;
  }
  function restart() {
    clearInterval(timer);
    if (reduceMotion.matches) return;
    timer = setInterval(function () { goTo(current + 1); }, 6000);
  }
  $(".hero-prev").addEventListener("click", function () { goTo(current - 1); restart(); });
  $(".hero-next").addEventListener("click", function () { goTo(current + 1); restart(); });
  addSwipe($(".hero"), function () { goTo(current + 1); restart(); }, function () { goTo(current - 1); restart(); });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) clearInterval(timer); else restart();
  });
  restart();

  /* Products gallery */
  var filtersEl = $("#filters");
  var galleryEl = $("#gallery");
  var activeFilter = "all";
  var visible = [];

  function mixed(photos) {
    var byCat = {};
    photos.forEach(function (p) { (byCat[p.cat] = byCat[p.cat] || []).push(p); });
    var keys = Object.keys(byCat);
    var out = [];
    var round = 0;
    while (out.length < photos.length) {
      keys.forEach(function (k, idx) {
        var list = byCat[(keys[(idx + round) % keys.length])];
        if (list && list.length) out.push(list.shift());
      });
      round++;
    }
    return out;
  }

  function photosFor(filter) {
    if (filter === "all") {
      var counts = {};
      return mixed(data.photos.filter(function (p) {
        counts[p.cat] = (counts[p.cat] || 0) + 1;
        return counts[p.cat] <= 10;
      }));
    }
    return data.photos.filter(function (p) { return p.cat === filter; });
  }

  function renderFilters() {
    var keys = Object.keys(categories).concat(["all"]);
    keys.forEach(function (key) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "filter-pill";
      b.dataset.filter = key;
      b.textContent = key === "all" ? "All" : categories[key];
      b.setAttribute("aria-pressed", key === activeFilter ? "true" : "false");
      b.addEventListener("click", function () { setFilter(key); });
      filtersEl.appendChild(b);
    });
  }

  function renderGallery() {
    visible = photosFor(activeFilter);
    galleryEl.innerHTML = "";
    var wideCount = 0;
    visible.forEach(function (p, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      var wide = p.shape === "wide" && wideCount++ % 2 === 0;
      btn.className = "gallery-item" + (wide ? " is-wide" : "") + " focus-" + p.focus;
      btn.setAttribute("aria-label", "Open photo: " + p.alt);
      var img = document.createElement("img");
      img.src = p.src;
      img.alt = p.alt;
      img.loading = "lazy";
      img.decoding = "async";
      img.width = p.w;
      img.height = p.h;
      btn.appendChild(img);
      btn.addEventListener("click", function () { openLightbox(i, btn); });
      galleryEl.appendChild(btn);
    });
  }

  function setFilter(key) {
    activeFilter = categories[key] ? key : "all";
    $all(".filter-pill").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.filter === activeFilter ? "true" : "false");
    });
    renderGallery();
  }

  renderFilters();
  renderGallery();

  /* Lightbox */
  var lb = $("#lightbox");
  var lbImg = $("#lbImage");
  var lbCap = $("#lbCaption");
  var lbIndex = 0;
  var lbReturn = null;

  function showLb(i) {
    lbIndex = (i + visible.length) % visible.length;
    var p = visible[lbIndex];
    lbImg.src = p.src;
    lbImg.alt = p.alt;
    lbCap.textContent = p.alt + " (" + (lbIndex + 1) + " / " + visible.length + ")";
  }
  function openLightbox(i, from) {
    lbReturn = from;
    showLb(i);
    lb.hidden = false;
    document.body.classList.add("menu-open");
    $(".lb-close", lb).focus();
  }
  function closeLightbox() {
    lb.hidden = true;
    document.body.classList.remove("menu-open");
    if (lbReturn) lbReturn.focus();
  }
  $(".lb-close", lb).addEventListener("click", closeLightbox);
  $(".lb-prev", lb).addEventListener("click", function () { showLb(lbIndex - 1); });
  $(".lb-next", lb).addEventListener("click", function () { showLb(lbIndex + 1); });
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
  addSwipe(lb, function () { showLb(lbIndex + 1); }, function () { showLb(lbIndex - 1); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") showLb(lbIndex - 1);
    else if (e.key === "ArrowRight") showLb(lbIndex + 1);
    else if (e.key === "Tab") {
      var f = $all("button", lb);
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* Sample reviews. Labelled Sample until real customer reviews are supplied. */
  function buildSampleReviews() {
    var first = ["Asha", "Ravi", "Meena", "Suresh", "Kavya", "Arun", "Divya", "Naveen", "Pooja", "Harish", "Lakshmi", "Karthik", "Anitha", "Prakash", "Deepa", "Manoj", "Shwetha", "Ramesh", "Bhavana", "Sanjay", "Geetha", "Vikram", "Nandini", "Ajay", "Rekha", "Sunil", "Padma", "Kiran", "Mamatha", "Rohit", "Savitha", "Ganesh", "Vidya", "Nagesh", "Aishwarya", "Pradeep", "Sowmya", "Mahesh", "Chaitra", "Raghu", "Hemalatha", "Sathish", "Anusha", "Lokesh", "Bharathi", "Chethan", "Pallavi", "Dinesh", "Jyothi", "Umesh"];
    var last = ["Rao", "Shetty", "Gowda", "Reddy", "Hegde", "Murthy", "Kulkarni", "Bhat", "Sharma", "Nair", "Iyer", "Patil", "Kamath", "Pai", "Desai"];
    var areas = ["Banashankari", "BSK 2nd Stage", "BSK 3rd Stage", "JP Nagar", "Jayanagar", "Basavanagudi", "Girinagar", "Kumaraswamy Layout", "Uttarahalli", "Padmanabhanagar", "Avalahalli", "Kathriguppe", "Hosakerehalli", "Chikkalasandra", "Nagarbhavi", "Vijayanagar", "Rajajinagar", "Malleshwaram", "Hebbal", "Yelahanka", "RT Nagar", "Indiranagar", "Koramangala", "HSR Layout", "BTM Layout", "Electronic City", "Whitefield", "Marathahalli", "KR Puram", "Bellandur", "Sarjapur", "Hennur", "Kalyan Nagar", "Jalahalli", "Yeshwanthpur", "Kengeri", "RR Nagar", "Basaveshwara Nagar", "Kanakapura Road", "Konanakunte", "Hulimavu", "Arekere", "Bannerghatta Road", "JP Nagar 7th Phase", "Gottigere", "Horamavu", "Ramamurthy Nagar", "Varthur", "Hoodi", "Domlur"];
    var jobs = ["stainless steel stair railing", "glass balcony railing", "frameless glass railing", "SS wood railing", "PVD gold handrail", "main gate", "safety door", "window grill"];
    var lines = [
      "Mahadev Steel fitted our {job}. The steel is polished, the joints are neat, and the site was left clean.",
      "We ordered a {job} for the new house. Measurement was accurate and the installation team finished on the day they promised.",
      "The {job} looks exactly like the sample we saw at the shop. Edges are smooth and the finish has stayed bright.",
      "Happy with the {job}. They explained the grades, used the pipes we asked for, and the fitting is solid.",
      "Our {job} was made to the staircase we have, not a ready size. The handrail is comfortable and the rods are straight.",
      "Good work on the {job}. Welding is tidy, the colour matches, and they came back once to adjust a clamp.",
      "The {job} has a clear, even finish. No wavy bars, and the glass sits tight in the fittings.",
      "We compared a few shops and chose Mahadev for the {job}. The quote was clear and the work matches it.",
      "The {job} was installed without damaging the tiles. The team was polite and packed up the scrap.",
      "Very neat {job}. You can see the alignment from the landing, and the posts do not shake.",
      "Asked for a {job} in a wood finish. The grain looks even and the steel underneath is still easy to wipe.",
      "The {job} was ready when they said it would be. Fixing took one visit and the hardware is all stainless.",
      "Our old railing was replaced with a {job}. The new one feels firmer and the shine is much better.",
      "Pleased with the {job}. They took site photos first, then fabricated it so the turns match our steps.",
      "The {job} suits the elevation. Neighbours have asked who made it, which says enough.",
      "Clean {job} with even gaps. The spigots are level and the handrail meets the wall properly.",
      "We wanted a simple {job} and that is what we got. No extra decoration, just straight work.",
      "The {job} was measured in the morning and the design was confirmed the same day. Installation was careful.",
      "Solid {job}. The gate closes without a drop and the latch lines up.",
      "The {job} has stayed the same colour after the rains. Glad we did not go for a thinner pipe.",
      "Mahadev handled our {job} from the drawing to the last screw. Communication on WhatsApp was quick.",
      "The {job} looks bright in daylight. No dull patches and no grinding marks on the bends.",
      "We added a {job} on the first floor. They carried the material up and did not mark the walls.",
      "The {job} was the right call for a small stair. It does not crowd the steps and still feels safe.",
      "Recommend them for a {job}. The shop showed real samples, and the site work matched those samples."
    ];
    var whens = ["3 days ago", "1 week ago", "2 weeks ago", "3 weeks ago", "1 month ago", "2 months ago", "3 months ago", "4 months ago", "6 months ago", "8 months ago", "11 months ago", "1 year ago"];
    var ratings = [5, 4.5, 4.8, 4.9, 4.7, 5, 4.6, 4.8, 5, 4.9];
    var reviews = [];
    for (var i = 0; i < 200; i++) {
      var job = jobs[i % jobs.length];
      reviews.push({
        name: first[i % first.length] + " " + last[(Math.floor(i / first.length) + (i % first.length)) % last.length],
        area: areas[i % areas.length] + ", Bangalore",
        stars: ratings[i % ratings.length],
        when: whens[(i * 3) % whens.length],
        text: lines[i % lines.length].replace("{job}", job)
      });
    }
    return reviews;
  }
  var sampleReviews = buildSampleReviews();
  var avatarColors = ["#1a73e8", "#e8710a", "#188038", "#a142f4", "#d93025", "#12b5cb", "#9334e6", "#f29900"];
  var reviewList = $("#reviewList");
  var moreBtn = $("#moreReviews");
  var shown = 0;

  var starSeq = 0;
  function starsHtml(n) {
    var html = "";
    for (var i = 0; i < 5; i++) {
      var fill = Math.max(0, Math.min(1, n - i));
      var id = "gstar" + (starSeq++);
      var pct = Math.round(fill * 1000) / 10;
      html += '<span class="gstar"><svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" x2="1" y1="0" y2="0"><stop offset="' + pct + '%" stop-color="#FBBC04"/><stop offset="' + pct + '%" stop-color="#E8EAED"/></linearGradient></defs><path fill="url(#' + id + ')" d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg></span>';
    }
    return html;
  }
  function renderReviews(count) {
    sampleReviews.slice(shown, shown + count).forEach(function (r, k) {
      var li = document.createElement("li");
      li.className = "review";
      var avatar = document.createElement("span");
      avatar.className = "review-avatar";
      avatar.style.background = avatarColors[(shown + k) % avatarColors.length];
      avatar.textContent = r.name.charAt(0);
      avatar.setAttribute("aria-hidden", "true");
      var body = document.createElement("div");
      body.innerHTML =
        '<div class="review-name"></div><div class="review-area"></div>' +
        '<div class="review-meta"><span class="stars" role="img" aria-label="' + r.stars.toFixed(1) + ' out of 5 stars">' + starsHtml(r.stars) + '</span><span class="review-when"></span></div>' +
        '<p class="review-text"></p>';
      $(".review-name", body).textContent = r.name;
      $(".review-area", body).textContent = r.area;
      $(".review-when", body).textContent = r.when;
      $(".review-text", body).textContent = r.text;
      li.appendChild(avatar);
      li.appendChild(body);
      reviewList.appendChild(li);
    });
    shown = Math.min(shown + count, sampleReviews.length);
    moreBtn.hidden = shown >= sampleReviews.length;
  }
  var avg = sampleReviews.reduce(function (s, r) { return s + r.stars; }, 0) / sampleReviews.length;
  $("#reviewsAverage").textContent = avg.toFixed(1);
  $("#reviewsStars").innerHTML = starsHtml(avg);
  $("#reviewsStars").setAttribute("role", "img");
  $("#reviewsStars").setAttribute("aria-label", "Average rating " + avg.toFixed(1) + " out of 5");
  $("#reviewsCount").textContent = sampleReviews.length + " reviews";
  renderReviews(5);
  moreBtn.addEventListener("click", function () { renderReviews(5); });

  $("#year").textContent = new Date().getFullYear();
})();
