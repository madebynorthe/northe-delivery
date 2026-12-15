const endpoint = "https://elbrwhvguzxyjqqbcgef.supabase.co/functions/v1/pet-patty-delivery";
const elements = Object.fromEntries([...document.querySelectorAll("[id]")].map(el => [el.id, el]));
const get = name => elements[name];
const fragment = new URLSearchParams(location.hash.slice(1));
const accessKey = fragment.get("acesso") || "";
const reviews = new Map();
const drafts = new Map();
const statuses = { approved: "Episódio aprovado", changes: "Ajuste solicitado" };
const thumb = (id, size) => `https://drive.google.com/thumbnail?id=${id}&sz=w${size}`;
const drivePreview = id => `https://drive.google.com/file/d/${id}/preview`;
let items = [];
let selected;
let sending = false;
let retry;

async function api(body) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) throw new Error(String(response.status));
  return payload;
}

function notice(message, error = false) {
  get("notice").dataset.error = String(error);
  get("notice").textContent = message;
}

function addEpisode(item) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "episode";
  button.dataset.item = item.id;
  const image = document.createElement("img");
  image.alt = "";
  image.loading = "lazy";
  image.src = thumb(item.coverId, 144);
  const copy = document.createElement("span");
  copy.className = "episode-copy";
  const title = document.createElement("strong");
  title.textContent = item.title;
  copy.append(title, document.createElement("small"));
  button.append(image, copy);
  button.addEventListener("click", () => select(item));
  get("episodes").append(button);
}

function renderReviews() {
  const count = reviews.size;
  get("count").textContent = `${count}/${items.length} revisados`;
  get("progress").max = items.length;
  get("progress").value = count;

  for (const button of get("episodes").children) {
    const id = button.dataset.item;
    const status = statuses[reviews.get(id)?.status] || "Pendente";
    button.setAttribute("aria-current", String(id === selected.id));
    button.querySelector("small").textContent = `Ep. ${id} · ${status}`;
  }

  const review = reviews.get(selected.id);
  get("badge").dataset.status = review?.status || "";
  get("badge").textContent = statuses[review?.status] || "Pendente";
  get("approve").disabled = sending || review?.status === "approved";
  get("request").disabled = sending;
  get("send").disabled = sending;
  get("feedback").textContent = review?.status === "changes" ? review.comment : "";
}

function showForm(visible) {
  get("form").hidden = !visible;
  get("request").setAttribute("aria-expanded", String(visible));
  if (visible) get("comment").focus();
}

function select(item) {
  if (selected === item) return;
  selected = item;
  video.pause();
  if (item.videoUrl) {
    drivePlayer.hidden = true;
    drivePlayer.removeAttribute("src");
    video.hidden = false;
    video.poster = thumb(item.videoId, 720);
    video.setAttribute("aria-label", `Vídeo completo: ${item.title}`);
    video.src = item.videoUrl;
  } else {
    useDrivePlayer(item);
  }
  get("episode-number").textContent = `Episódio ${item.id}`;
  get("episode-title").textContent = item.title;
  get("cover").src = thumb(item.coverId, 960);
  get("cover").alt = `Capa: ${item.title}`;
  get("external-video").href = `https://drive.google.com/file/d/${item.videoId}/view`;
  get("caption").open = false;
  get("caption-text").textContent = item.caption;
  get("comment").value = drafts.get(item.id) ?? reviews.get(item.id)?.comment ?? "";
  get("copy").textContent = "Copiar legenda";
  showForm(false);
  notice("");
  renderReviews();
}

const video = get("video");
const drivePlayer = get("drive-player");
const videoFrame = video.parentElement;

new ResizeObserver(([entry]) => {
  videoFrame.style.setProperty("--drive-scale", entry.contentRect.width / 360);
}).observe(videoFrame);

function useDrivePlayer(item) {
  video.hidden = true;
  if (video.hasAttribute("src")) {
    video.removeAttribute("src");
    video.load();
  }
  drivePlayer.title = `Vídeo completo: ${item.title}`;
  drivePlayer.src = drivePreview(item.videoId);
  drivePlayer.hidden = false;
}

video.addEventListener("error", () => {
  if (selected && !video.hidden && video.error?.code !== MediaError.MEDIA_ERR_ABORTED) useDrivePlayer(selected);
});

get("open-cover").addEventListener("click", () => {
  get("large-cover").src = thumb(selected.coverId, 1600);
  get("large-cover").alt = get("cover").alt;
  get("zoom").showModal();
});
get("close-cover").addEventListener("click", () => get("zoom").close());
get("zoom").addEventListener("click", event => {
  if (event.target === get("zoom")) get("zoom").close();
});

get("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(selected.caption);
    get("copy").textContent = "Legenda copiada";
  } catch {
    get("copy").textContent = "Selecione o texto para copiar";
  }
});

get("request").addEventListener("click", () => showForm(true));
get("cancel").addEventListener("click", () => {
  showForm(false);
  get("request").focus();
});
get("comment").addEventListener("input", () => drafts.set(selected.id, get("comment").value));
get("approve").addEventListener("click", () => submit("approved", ""));
get("form").addEventListener("submit", event => {
  event.preventDefault();
  const comment = get("comment").value.trim();
  if (!comment) {
    notice("Descreva o ajuste antes de enviar.", true);
    get("comment").focus();
    return;
  }
  submit("changes", comment);
});

async function submit(status, comment) {
  if (sending) return;
  const itemId = selected.id;
  const signature = JSON.stringify([itemId, status, comment]);
  if (retry?.signature !== signature) retry = { signature, requestId: crypto.randomUUID() };

  sending = true;
  renderReviews();
  notice("Enviando…");
  try {
    const { review } = await api({ action: "review", itemId, status, comment, requestId: retry.requestId });
    reviews.set(itemId, review);
    retry = undefined;
    drafts.delete(itemId);
    if (selected.id === itemId) {
      get("comment").value = review.comment || "";
      showForm(false);
      notice(status === "approved" ? "Episódio aprovado." : "Pedido de ajuste registrado.");
      get("notice").tabIndex = -1;
      get("notice").focus();
    }
  } catch {
    if (selected.id === itemId) notice("Não foi possível confirmar o envio. Tente novamente.", true);
  } finally {
    sending = false;
    renderReviews();
  }
}

async function load() {
  get("startup").textContent = "Carregando a entrega…";
  try {
    const data = await api({ action: "load" });
    items = data.items;
    for (const row of data.reviews) reviews.set(row.item_id, row);
    for (const item of items) addEpisode(item);
    select(items[0]);
    get("startup").hidden = true;
    get("delivery").hidden = false;
    get("delivery").classList.add("entered");
  } catch (error) {
    if (error.message === "401") {
      get("startup").textContent = "Para abrir a entrega, use o link completo da entrega.";
      return;
    }
    get("startup").textContent = "Não foi possível carregar a entrega.";
    const button = document.createElement("button");
    button.className = "button secondary";
    button.textContent = "Tentar novamente";
    button.addEventListener("click", load);
    get("startup").append(button);
  }
}

if (accessKey) load();
else get("startup").textContent = "Para abrir a entrega, use o link completo da entrega.";
