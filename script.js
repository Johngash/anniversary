if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

window.scrollTo(0, 0);
window.addEventListener("pageshow", () => window.scrollTo(0, 0));

const a = document.getElementById("backgroundMusic");
const autoscrollButton = document.getElementById("autoscrollButton");
const floatingAutoscrollButton = document.getElementById("floatingAutoscrollButton");
const floatingAutoscrollIcon = floatingAutoscrollButton.querySelector("span");
const thumbnailWidth = window.innerWidth <= 768 ? 600 : 1000;
let musicSequenceStarted = false;
let autoScrollStarted = false;
let autoScrollTimer = null;
const AUTO_SCROLL_STEP = 0.15;
let autoScrollSpeedMultiplier = 1;
let feelMyLoveTriggerTime = null;
let bestPartTriggerTime = null;
let musicPausedByFloatingButton = false;
let musicStoppedAtEnd = false;
let transitionTarget = null;
let transitionToken = 0;
const initialMusicSrc = a.querySelector("source")?.getAttribute("src") || "assets/Eastside.mp3";
let usingFallbackSrcOnPrimary = false;
const feelMyLove = new Audio("assets/Feel_My_Love.mp3");
const bestPart = new Audio("assets/Best_Part_a_Visual.mp3");
const TRACK_START_TIMES = new Map([[bestPart, 21]]);
[feelMyLove, bestPart].forEach((track) => {
  track.loop = true;
  track.preload = "auto";
});
let activeMusic = a;
let currentTrack = a;

function activateMusic(event) {
  if (event.target.closest("#floatingAutoscrollButton")) return;
  if (musicStoppedAtEnd || !activeMusic.paused) return;

  if (!musicSequenceStarted) {
    musicSequenceStarted = true;
    a.currentTime = 0;
  }

  activeMusic.play().catch(() => {
    musicSequenceStarted = false;
  });
  musicPausedByFloatingButton = false;
}

window.addEventListener("pointerdown", activateMusic, { capture: true });
window.addEventListener("click", activateMusic, { capture: true });

function updateFloatingAutoscrollButton() {
  const isVisible = window.scrollY > 20;
  floatingAutoscrollButton.classList.toggle("is-visible", isVisible);
  floatingAutoscrollButton.style.display = isVisible ? "grid" : "none";
  floatingAutoscrollIcon.textContent = autoScrollStarted ? "❚❚" : "▶";
  floatingAutoscrollButton.setAttribute("aria-label", autoScrollStarted ? "Pause autoscroll" : "Start autoscroll");
  floatingAutoscrollButton.setAttribute("title", autoScrollStarted ? "Pause autoscroll" : "Start autoscroll");
}

function stopAutoScroll() {
  if (autoScrollTimer !== null) {
    clearInterval(autoScrollTimer);
    autoScrollTimer = null;
  }
  autoScrollStarted = false;
  autoscrollButton.textContent = "▶ Start autoscroll";
  autoscrollButton.setAttribute("aria-label", "Start autoscroll");
  autoscrollButton.setAttribute("title", "Start autoscroll");
  autoscrollButton.classList.remove("is-active");
  updateFloatingAutoscrollButton();
}

function startAutoScroll(event) {
  if (event) event.preventDefault();
  if (autoScrollStarted) return;
  autoScrollStarted = true;
  autoscrollButton.textContent = "Autoscrolling…";
  autoscrollButton.setAttribute("aria-label", "Pause autoscroll");
  autoscrollButton.setAttribute("title", "Pause autoscroll");
  autoscrollButton.classList.add("is-active");
  updateFloatingAutoscrollButton();
  let autoScrollPosition = window.scrollY;

  autoScrollTimer = setInterval(() => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const nextPosition = Math.min(
      autoScrollPosition + AUTO_SCROLL_STEP * autoScrollSpeedMultiplier,
      maxScroll
    );

    if (nextPosition >= maxScroll) {
      window.scrollTo(0, maxScroll);
      stopAutoScroll();
      return;
    }

    autoScrollPosition = nextPosition;
    window.scrollTo(0, nextPosition);
  }, 20);
}

autoscrollButton.addEventListener("click", (event) => {
  event.preventDefault();
  if (autoScrollStarted) {
    stopAutoScroll();
  } else {
    startAutoScroll();
  }
});

floatingAutoscrollButton.addEventListener("click", (event) => {
  event.preventDefault();

  if (autoScrollStarted) {
    stopAutoScroll();
    stopMusic({ fade: false, resetTrack: false });
    musicPausedByFloatingButton = true;
    return;
  }

  if (!musicStoppedAtEnd) {
    if (musicPausedByFloatingButton) {
      activeMusic.play().catch(() => { });
      musicPausedByFloatingButton = false;
    } else if (!musicSequenceStarted) {
      musicSequenceStarted = true;
      a.currentTime = 0;
      a.play().catch(() => { });
    } else if (a.paused && feelMyLove.paused && bestPart.paused) {
      activeMusic.play().catch(() => { });
    }
  }

  startAutoScroll();
});

window.addEventListener("scroll", updateFloatingAutoscrollButton, { passive: true });
updateFloatingAutoscrollButton();

// A long press doubles autoscroll speed; a moving finger remains a normal swipe.
let longPressTimer = null;

window.addEventListener("touchstart", (event) => {
  if (event.target.closest("#floatingAutoscrollButton, #autoscrollButton")) return;

  longPressTimer = setTimeout(() => {
    autoScrollSpeedMultiplier = 2;
  }, 600);
}, { passive: true });

window.addEventListener("touchmove", () => {
  clearTimeout(longPressTimer);
  longPressTimer = null;
  autoScrollSpeedMultiplier = 1;
  if (autoScrollTimer !== null) stopAutoScroll();
}, { passive: true });

["touchend", "touchcancel"].forEach((eventName) => {
  window.addEventListener(eventName, () => {
    clearTimeout(longPressTimer);
    longPressTimer = null;
    autoScrollSpeedMultiplier = 1;
  }, { passive: true });
});

const IMAGE_PRELOAD_CONCURRENCY = 3;

function preloadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = url;
  });
}

async function preloadImages(batches, limit = Infinity) {
  const urls = batches
    .flatMap((batch) => batch.photos.map((photo) => photo.url))
    .slice(0, limit);

  for (let i = 0; i < urls.length; i += IMAGE_PRELOAD_CONCURRENCY) {
    const group = urls.slice(i, i + IMAGE_PRELOAD_CONCURRENCY);
    await Promise.all(group.map(preloadImage));
  }
}

function stopMusic({ fade = false, resetTrack = false } = {}) {
  const myToken = ++transitionToken;
  transitionTarget = null;
  if (resetTrack) {
    currentTrack = null;
  }

  const tracks = [a, feelMyLove, bestPart];
  gsap.killTweensOf(tracks);

  if (!fade) {
    tracks.forEach((track) => {
      track.pause();
      track.volume = 1;
    });
    return;
  }

  tracks.forEach((track) => {
    if (!track.paused) {
      gsap.to(track, {
        volume: 0,
        duration: 1.5,
        onComplete: () => {
          if (myToken !== transitionToken) return;
          track.pause();
          track.volume = 1;
        }
      });
    } else {
      track.volume = 1;
    }
  });
}

function applyStartTime(audioEl, startTime, token) {
  const seek = () => {
    if (token !== transitionToken) return;
    try {
      audioEl.currentTime = startTime;
    } catch {}
  };

  if (audioEl.readyState >= 1) {
    seek();
  } else if (startTime > 0) {
    audioEl.addEventListener("loadedmetadata", seek, { once: true });
  }
}

function fadeToMusic(track) {
  if (currentTrack === track || transitionTarget === track) return;

  const previousMusic = activeMusic;
  const myToken = ++transitionToken;
  const startTime = TRACK_START_TIMES.get(track) ?? 0;
  transitionTarget = track;

  if (track === a && usingFallbackSrcOnPrimary) {
    a.src = initialMusicSrc;
    a.load();
    usingFallbackSrcOnPrimary = false;
  }

  gsap.killTweensOf(track);
  applyStartTime(track, startTime, myToken);
  track.volume = 0;
  track.play()
    .then(() => {
      if (myToken !== transitionToken || musicPausedByFloatingButton) {
        track.pause();
        track.volume = 1;
        return;
      }
      transitionTarget = null;
      currentTrack = track;
      activeMusic = track;
      if (previousMusic !== track) {
        gsap.killTweensOf(previousMusic);
        if (!previousMusic.paused) {
          gsap.to(previousMusic, {
            volume: 0,
            duration: 2,
            onComplete: () => {
              if (activeMusic !== previousMusic && transitionTarget !== previousMusic) {
                previousMusic.pause();
                previousMusic.volume = 1;
              }
            }
          });
        } else {
          previousMusic.volume = 1;
        }
      }
      gsap.killTweensOf(track);
      gsap.to(track, {
        volume: 1,
        duration: 2
      });
    })
    .catch(() => {
      if (myToken !== transitionToken || musicPausedByFloatingButton) {
        return;
      }
      transitionTarget = null;
      if (track === a) {
        return;
      }
      // Reuse the already-unlocked audio element if the browser rejects
      // playback from the separate transition audio element.
      gsap.killTweensOf(previousMusic);
      if (previousMusic !== a) {
        previousMusic.pause();
        previousMusic.volume = 1;
      }
      a.src = track.src;
      a.loop = true;
      a.volume = 1;
      a.load();
      applyStartTime(a, startTime, myToken);
      usingFallbackSrcOnPrimary = true;
      currentTrack = track;
      activeMusic = a;
      a.play()
        .catch(() => {});
    });
}

const password = prompt("Enter Password");
fetch("encrypt.json")
  .then(response => response.json())
  .then(async ({ batches }) => {
    batches.forEach(batch => {
      batch.photos.forEach(photo => {
        photo.url = decrypt(password, photo.url);
        if (photo.url.includes("drive.google.com/thumbnail")) {
          photo.url = photo.url.replace(/&sz=w\d+/, `&sz=w${thumbnailWidth}`);
        }
      });
    });

    // Only wait for the first few images so the page appears quickly.
    await preloadImages(batches, 3);

    const wrapper = document.getElementById("boxWrapper");
    const isMobile = window.innerWidth <= 768;
    const tl = gsap.timeline({ paused: true });

    // Fade text content smoothly on initial scroll
    tl.to("#contentWrapper", { opacity: 0, y: -40, duration: 0.4, ease: "power1.out" }, 0);

    const GAP = 0.7;            // time between photos in a batch
    const TITLE_LENGTH = 0.8;   // how long the title shows before the first photo starts
    const PAUSE = 0.2;          // breathing room between batches

    const totalPhotos = batches.reduce((sum, b) => sum + b.photos.length, 0);
    let cursor = 0.5;           // running position on the timeline
    let globalIndex = 0;        // counts photos across all batches

    batches.forEach(batch => {
      const batchTitle = batch.title.trim().toLowerCase();
      if (feelMyLoveTriggerTime === null && batchTitle === "january 2026") {
        feelMyLoveTriggerTime = cursor;
      }
      if (bestPartTriggerTime === null && batchTitle === "september 2026") {
        bestPartTriggerTime = cursor;
      }

      // --- batch title ---
      // --- batch title + subtitle ---
      const intro = document.createElement("div");
      intro.className = "batch-intro";

      const title = document.createElement("h2");
      title.className = "batch-title";
      title.textContent = batch.title;
      intro.appendChild(title);

      if (batch.subtitle) {
        const sub = document.createElement("p");
        sub.className = "batch-subtitle";
        sub.textContent = batch.subtitle;
        intro.appendChild(sub);
      }

      document.body.appendChild(intro);
      gsap.set(intro, { autoAlpha: 0, scale: 0.8, xPercent: -50, yPercent: -50 });

      tl.fromTo(intro,
        { autoAlpha: 0, scale: 0.8, xPercent: -50, yPercent: -50 },
        { autoAlpha: 1, scale: 1, xPercent: -50, yPercent: -50, duration: 0.4, ease: "power2.out", immediateRender: false },
        cursor
      )
        .to(intro,
          { autoAlpha: 0, scale: 1.1, duration: 0.3, ease: "power1.in" },
          cursor + TITLE_LENGTH - 0.2
        );

      tl.fromTo(title,
        { autoAlpha: 0, scale: 0.8 },
        { autoAlpha: 1, scale: 1, duration: 0.4, ease: "power2.out", immediateRender: false },
        cursor
      )
        .to(title,
          { autoAlpha: 0, scale: 1.1, duration: 0.3, ease: "power1.in" },
          cursor + TITLE_LENGTH - 0.2
        );

      // --- photos in this batch ---
      const start = cursor + TITLE_LENGTH;

      batch.photos.forEach((p, i) => {
        const box = document.createElement("div");
        box.className = "box";
        box.style[p.x > 0.5 ? "left" : "right"] = `${50 + 10 * p.x}%`;
        box.style.top = `${100 * p.y}%`;

        const img = document.createElement("img");
        img.decoding = "async";
        img.loading = "lazy";
        img.src = p.url;
        box.appendChild(img);

        const caption = document.createElement("p");
        caption.className = "caption";
        caption.textContent = p.text;
        const onRightHalf = p.x > 0.5;
        const gap = isMobile ? 16 : 40;
        caption.style[onRightHalf ? "right" : "left"] = `calc(100% + ${gap}px)`;
        caption.style.textAlign = onRightHalf ? "right" : "left";
        box.appendChild(caption);

        wrapper.appendChild(box);

        gsap.set(box, { autoAlpha: 0, zIndex: totalPhotos - globalIndex });
        gsap.set(caption, { autoAlpha: 0, yPercent: -50 });

        const time = start + i * GAP;
        const zStart = -((isMobile ? 400 : 1000) - globalIndex);
        const dir = onRightHalf ? 1 : -1;

        tl.fromTo(box, { z: zStart }, { z: 120 - globalIndex, duration: 1.1, ease: "none", immediateRender: false }, time)
          .fromTo(box, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: "power1.in", immediateRender: false }, time)
          .to(box, { autoAlpha: 0, duration: 0.25, ease: "power1.out" }, time + 0.85);

        tl.fromTo(caption,
          { autoAlpha: 0, x: dir * 20, yPercent: -50 },
          { autoAlpha: 1, x: 0, yPercent: -50, duration: 0.3, ease: "power2.out", immediateRender: false },
          time + 0.25
        )
          .to(caption, { autoAlpha: 0, x: dir * 10, duration: 0.2, ease: "power1.in" }, time + 0.65);

        globalIndex++;
      });

      // move the cursor to where the last photo finishes, then add a pause
      cursor = start + (batch.photos.length - 1) * GAP + 1.1 + PAUSE;
    });

    let target = 0;
    let current = 0;
    const indicator = document.getElementById("indicator");
    const feelMyLoveProgress = feelMyLoveTriggerTime === null ? null : feelMyLoveTriggerTime / tl.duration();
    const bestPartProgress = bestPartTriggerTime === null ? null : bestPartTriggerTime / tl.duration();

    window.addEventListener("scroll", () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      target = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
    });

    const SCROLL_END_THRESHOLD = 0.998;
    const SCROLL_RESUME_THRESHOLD = 0.99;

    gsap.ticker.add(() => {
      current += 0.08 * (target - current);
      tl.progress(current);

      if (target >= SCROLL_END_THRESHOLD && current >= SCROLL_END_THRESHOLD) {
        if (!musicStoppedAtEnd) {
          musicStoppedAtEnd = true;
          stopMusic({ fade: true, resetTrack: true });
        }
      } else {
        if (current < SCROLL_RESUME_THRESHOLD) {
          musicStoppedAtEnd = false;
        }
        if (musicSequenceStarted && !musicPausedByFloatingButton && !musicStoppedAtEnd) {
          let desiredTrack = a;
          if (bestPartProgress !== null && current >= bestPartProgress) {
            desiredTrack = bestPart;
          } else if (feelMyLoveProgress !== null && current >= feelMyLoveProgress) {
            desiredTrack = feelMyLove;
          }
          fadeToMusic(desiredTrack);
        }
      }

      indicator.textContent = `SCROLL: ${Math.round(current * 100)}%`;
    });
  });
