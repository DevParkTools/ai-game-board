const EXTRA = {
  en: {
    navBoard: "Board", navEvents: "Events", best: "Best games", daily: "Today", weekly: "This week", allTime: "All time", fFollow: "Followed makers", blogLead: "Read the stories of people who make games.", blogConnected: "Connected blogs", blogRead: "Read on the blog →", blogSee: "Visit blog →", blogEmpty: "Your blog could be here", blogMore: "All blog posts", blogAdd: "+ Connect my blog", games: "games",
    c_free: "Talk", c_question: "Questions", c_team: "Team up", write: "Write a post", boardBody: "What would you like to say?", register: "Post", tagPh: "Tags, up to 3 (e.g. puzzle idle)", shotsLabel: "More screenshots (up to 4)", home: "Home", saved: "Saved",
    votes: "Likes", comments: "Comments", vote: "Recommend", voted: "Recommended. Thank you!", votedAlready: "You already recommended it today.", follow: "Follow maker", following: "Following", devLog: "Dev logs", shots: "Screenshots", reply: "Reply", replyTo: "Replying to", cancel: "Cancel", commentPh: "Write a comment", madeIt: "Maker", noComments: "No comments yet.", noThreads: "No posts yet. Write the first one.", bad_tags: "Tags take letters and numbers, up to 3.", taken_name: "That nickname belongs to someone else.", sent: "Posted.", eventMark: "Event", noticeMark: "Notice", until: "until", noTags: "All tags", connectTitle: "Add yours", addGame: "Post a game", addBlog: "Connect a blog", gameStep1: "Paste your game link.", gameStep2: "Check the title and description, add a nickname.", gameStep3: "Press post. Done.", extra: "More options (images, platforms, tags)", curated: "Picked by the operator", curatedNote: "The operator posted this with the creator's permission. To remove it, press Report or send feedback.", creditPh: "Creator name (when posting for someone else)", permission: "The creator allowed me to post this", needPermission: "Check that the creator allowed it.", myCode: "My code", codeHelp: "Use the same nickname on another device with this code. Never share it.", copyCode: "Copy my code", codePh: "Code", useCode: "Continue with code", noCode: "No code for this nickname in this browser.", codeOk: "Connected.", codeBad: "Nickname and code do not match.", policy: "Privacy and rules"
  },
  ko: {
    navBoard: "게시판", navEvents: "게임잼·이벤트", best: "베스트 게임", daily: "일간", weekly: "주간", allTime: "전체", fFollow: "팔로우한 제작자", blogLead: "게임을 만든 사람의 이야기를 읽어 보세요.", blogConnected: "연동한 블로그", blogRead: "블로그에서 읽기 →", blogSee: "블로그 보러 가기 →", blogEmpty: "이 자리에 내 블로그를 올려 보세요", blogMore: "글 전체 보기", blogAdd: "+ 내 블로그 연동", games: "개 게임",
    c_free: "자유", c_question: "질문", c_team: "팀원 모집", write: "글쓰기", boardBody: "내용을 적어 주세요", register: "등록", tagPh: "태그 최대 3개 (예: 퍼즐 방치형)", shotsLabel: "스크린샷 추가 (최대 4장)", home: "홈", saved: "보관함",
    votes: "추천", comments: "댓글", vote: "추천하기", voted: "추천했습니다. 고맙습니다!", votedAlready: "오늘은 이미 추천했습니다.", follow: "제작자 팔로우", following: "팔로우 중", devLog: "개발일지", shots: "스크린샷", reply: "답글", replyTo: "답글 대상", cancel: "취소", commentPh: "댓글을 적어 주세요", madeIt: "제작자", noComments: "아직 댓글이 없습니다.", noThreads: "아직 글이 없습니다. 첫 글을 남겨 주세요.", bad_tags: "태그는 글자와 숫자로 3개까지입니다.", taken_name: "다른 사람이 쓰는 닉네임입니다.", sent: "등록했습니다.", eventMark: "이벤트", noticeMark: "공지", until: "마감", noTags: "전체 태그", connectTitle: "내 것 올리기", addGame: "게임 올리기", addBlog: "블로그 연동", gameStep1: "게임 링크를 붙여넣습니다.", gameStep2: "제목과 소개를 확인하고 닉네임을 적습니다.", gameStep3: "게임 올리기를 누르면 끝.", extra: "더 꾸미기 (이미지·플랫폼·태그, 선택)", curated: "운영자 소개", curatedNote: "만든 사람의 허락을 받아 운영자가 올렸습니다. 내리려면 신고를 누르거나 의견을 보내 주세요.", creditPh: "원작자 이름 (대신 올릴 때)", permission: "만든 사람에게 허락받았습니다", needPermission: "만든 사람의 허락을 받았는지 체크해 주세요.", myCode: "내 코드", codeHelp: "이 코드로 다른 기기에서도 같은 닉네임을 씁니다. 남에게 알려주지 마세요.", copyCode: "내 코드 복사", codePh: "코드", useCode: "코드로 이어 쓰기", noCode: "이 브라우저에 저장된 코드가 없습니다.", codeOk: "연결했습니다.", codeBad: "닉네임과 코드가 맞지 않습니다.", policy: "개인정보·이용규칙"
  }
};

let tag = new URLSearchParams(location.search).get("tag") ?? "";
let bestRange = "votes";
let boardCategory = "all";
let threads = [];
let notices = [];
let openThread = null;
const follows = new Set((() => {
  try {
    return JSON.parse(localStorage.getItem("board-follow")) ?? [];
  } catch {
    return [];
  }
})());

const whoami = async (key) => {
  const sent = await send("me", {}, key);
  return sent.ok ? sent.data : null;
};

const checkAdmin = async () => {
  const key = readKey($("form").elements.name.value.trim());
  try {
    $("curate").hidden = !(key && (await whoami(key))?.admin);
  } catch {
    $("curate").hidden = true;
  }
};

const fetchList = async (route) => {
  const response = await fetch(`${API}/${route}`);
  if (!response.ok) throw new Error(response.status);
  return response.json();
};

const tagChips = (parent, post) => {
  if (!post.tags?.length) return;
  const box = add(parent, "div");
  box.className = "tagline";
  for (const name of post.tags) {
    action(box, `#${name}`, () => {
      tag = name;
      limit = PAGE;
      if (detail.open) detail.close();
      update();
      $("games").scrollIntoView();
    });
  }
};

const renderTags = () => {
  const counts = new Map();
  for (const post of posts) {
    for (const name of post.tags ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const names = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a)).slice(0, 12);
  if (tag && !names.includes(tag)) names.push(tag);
  $("tags").replaceChildren();
  if (!names.length) return;
  for (const name of ["", ...names]) {
    action($("tags"), name ? `#${name}` : t("noTags"), () => {
      tag = name;
      limit = PAGE;
      update();
    }).setAttribute("aria-pressed", String(tag === name));
  }
};

const renderBest = () => {
  const top = posts.filter((post) => !hidden.has(post.id) && post[bestRange] > 0).sort((a, b) => b[bestRange] - a[bestRange] || b.id - a.id).slice(0, 5);
  $("best").hidden = !posts.some((post) => post.votes > 0);
  const fragment = document.createDocumentFragment();
  for (const post of top) {
    const item = add(fragment, "li");
    const button = action(item, "", () => open(post));
    cover(button, post, "wide");
    add(button, "strong", titleOf(post));
    add(button, "small", `${t("votes")} ${post[bestRange]}`);
  }
  if (!top.length) add(fragment, "li", t("none")).className = "empty";
  $("bestList").replaceChildren(fragment);
};

const voteButton = (parent, post) => {
  const button = iconButton(parent, "thumbs-up", t("vote"), async () => {
    button.disabled = true;
    try {
      const sent = await send("vote", { id: post.id });
      if (!sent.ok) {
        toast(explain(sent.status, "vote", sent.data.error));
      } else if (sent.data.counted) {
        for (const range of ["votes", "votes_day", "votes_week"]) post[range] = (post[range] ?? 0) + 1;
        count.textContent = post.votes;
        toast(t("voted"));
        render();
      } else {
        toast(t("votedAlready"));
      }
    } catch {
      toast(t("network"));
    }
    button.disabled = false;
  });
  button.className = "vote";
  const count = add(button, "span", post.votes ?? 0);
};

const followButton = (parent, post) => {
  const maker = makerOf(post);
  const button = action(parent, "", () => {
    if (!follows.delete(maker)) follows.add(maker);
    write("board-follow", [...follows]);
    paint();
    render();
  });
  const paint = () => {
    const on = follows.has(maker);
    const label = t(on ? "following" : "follow");
    button.replaceChildren();
    icon(button, on ? "user-check" : "user-plus");
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(on));
  };
  paint();
};

const gallery = (parent, post) => {
  if (!post.shots?.length) return;
  add(parent, "h4", t("shots"));
  const box = add(parent, "div");
  box.className = "shots";
  for (const source of post.shots) {
    const link = add(box, "a");
    link.href = source;
    link.target = "_blank";
    link.rel = "noopener";
    const image = add(link, "img");
    image.src = source;
    image.alt = titleOf(post);
    image.loading = "lazy";
  }
};

const devLogs = (parent, post) => {
  const blog = blogs.find((item) => item.maker === makerOf(post));
  if (!blog?.posts.length) return;
  add(parent, "h4", t("devLog"));
  const box = add(parent, "ul");
  box.className = "logs";
  for (const entry of blog.posts.slice(0, 3)) {
    const link = add(add(box, "li"), "a", entry.title);
    link.href = entry.link;
    link.target = "_blank";
    link.rel = "noopener nofollow ugc";
  }
};

const talk = (parent, target) => {
  add(parent, "h4", t("comments"));
  const box = add(parent, "div");
  box.className = "talk";
  const items = add(box, "ul");
  const entry = add(box, "form");
  const replying = add(entry, "p");
  replying.hidden = true;
  const name = add(entry, "input");
  name.placeholder = t("nick");
  name.required = true;
  name.minLength = 2;
  name.maxLength = 40;
  name.value = read("board-nick", "");
  name.setAttribute("aria-label", t("nick"));
  const body = add(entry, "textarea");
  body.placeholder = t("commentPh");
  body.required = true;
  body.maxLength = 500;
  body.setAttribute("aria-label", t("commentPh"));
  const button = add(entry, "button", t("register"));
  const note = add(entry, "p");
  note.className = "note";
  note.setAttribute("role", "status");
  let parentId = null;
  const answer = (comment) => {
    parentId = comment?.id ?? null;
    replying.replaceChildren();
    replying.hidden = !comment;
    if (!comment) return;
    add(replying, "span", `${t("replyTo")} ${comment.name} `);
    action(replying, t("cancel"), () => answer(null));
    body.focus();
  };
  const line = (list, comment) => {
    const item = add(list, "li");
    const head = add(item, "div");
    add(head, "strong", comment.name);
    if (comment.maker) add(head, "em", t("madeIt"));
    add(head, "small", timeAgo(comment.created_at));
    add(item, "p", comment.body);
    const tools = add(item, "div");
    if (!comment.parent_id) action(tools, t("reply"), () => answer(comment));
    action(tools, t("report"), () => report("comment", comment.id));
    return item;
  };
  const refresh = async () => {
    try {
      const comments = await fetchList(`comments?${new URLSearchParams(target)}`);
      items.replaceChildren();
      for (const comment of comments.filter((item) => !item.parent_id)) {
        const item = line(items, comment);
        const replies = comments.filter((reply) => reply.parent_id === comment.id);
        if (!replies.length) continue;
        const list = add(item, "ul");
        for (const reply of replies) line(list, reply);
      }
      if (!comments.length) add(items, "li", t("noComments")).className = "empty";
    } catch {
      items.replaceChildren();
      add(items, "li", t("loadFail")).className = "empty";
    }
  };
  entry.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    note.textContent = t("posting");
    const nickname = name.value.trim();
    try {
      const sent = await send("comments", { ...target, parent: parentId, name: nickname, body: body.value.trim() }, readKey(nickname));
      note.textContent = sent.ok ? t("sent") : explain(sent.status, "comments", sent.data.error);
      if (sent.ok) {
        write("board-nick", nickname);
        body.value = "";
        answer(null);
        await refresh();
      }
    } catch {
      note.textContent = t("network");
    }
    button.disabled = false;
  });
  refresh();
};

const report = async (type, id) => {
  try {
    const sent = await send("report", { type, id });
    toast(sent.ok ? t("reported") : explain(sent.status, "report", sent.data.error));
  } catch {
    toast(t("network"));
  }
};

const openTopic = (thread) => {
  openThread = thread;
  current = null;
  detail.replaceChildren();
  const close = action(detail, "✕", () => detail.close());
  close.className = "close";
  close.setAttribute("aria-label", t("close"));
  add(detail, "h3", thread.title);
  add(detail, "p", `${t(`c_${thread.category}`)} · ${thread.name} · ${timeAgo(thread.created_at)}`).className = "note";
  add(detail, "p", thread.body);
  const row = add(detail, "div");
  row.className = "row";
  action(row, t("report"), () => report("thread", thread.id));
  talk(detail, { thread: thread.id });
  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
};

const renderThreads = () => {
  const shown = threads.filter((thread) => boardCategory === "all" || thread.category === boardCategory);
  const fragment = document.createDocumentFragment();
  for (const thread of shown.slice(0, 20)) {
    const button = action(add(fragment, "li"), "", () => openTopic(thread));
    add(button, "span", t(`c_${thread.category}`));
    add(button, "strong", thread.title);
    add(button, "small", `${thread.name} · ${timeAgo(thread.created_at)} · ${t("comments")} ${thread.comments}`);
  }
  if (!shown.length) add(fragment, "li", t("noThreads")).className = "empty";
  $("threads").replaceChildren(fragment);
};

const renderNews = () => {
  const box = $("news");
  box.replaceChildren();
  box.hidden = !notices.length;
  $("navEvents").hidden = !notices.some((item) => item.kind === "event");
  for (const item of notices) {
    const line = add(box, "p");
    add(line, "strong", t(item.kind === "event" ? "eventMark" : "noticeMark"));
    const link = item.url?.startsWith("https://");
    const title = add(line, link ? "a" : "span", item.title);
    if (link) {
      title.href = item.url;
      title.target = "_blank";
      title.rel = "noopener";
    }
    if (item.ends_on) add(line, "small", `${t("until")} ${item.ends_on}`);
  }
};

const outLink = (parent, label, href) => {
  const link = add(parent, "a", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener nofollow ugc";
  return link;
};

const showForm = (id) => {
  for (const button of $("addTabs").children) button.setAttribute("aria-pressed", String(button.dataset.form === id));
  for (const name of ["form", "blogForm"]) $(name).hidden = name !== id;
  for (const guide of document.querySelectorAll("[data-for]")) guide.hidden = guide.dataset.for !== id;
};

const connectBlog = () => {
  showForm("blogForm");
  $("submit").scrollIntoView();
};

const renderBlogs = () => {
  const items = blogs.flatMap((blog) => blog.posts.map((post) => ({ ...post, blog }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const fragment = document.createDocumentFragment();
  items.forEach((item, index) => {
    const article = add(fragment, "article");
    if (!index) article.className = "lead-post";
    if (item.image?.startsWith("https://")) {
      const image = add(article, "img");
      image.src = item.image;
      image.alt = "";
      image.loading = "lazy";
      image.addEventListener("error", () => image.remove());
    }
    const body = add(article, "div");
    add(body, "small", `${item.blog.maker} · ${item.date ? new Date(item.date).toLocaleDateString(lang) : item.blog.title}`);
    outLink(add(body, "h3"), item.title, item.link);
    add(body, "p", item.summary);
    if (!index) outLink(body, t("blogRead"), item.link);
  });
  if (!items.length) add(fragment, "p", t("blogNone"));
  $("blogList").replaceChildren(fragment);
  const cards = document.createDocumentFragment();
  for (const blog of blogs.slice(0, 11)) {
    const card = add(cards, "div");
    add(card, "b", blog.maker.slice(0, 1).toUpperCase());
    const body = add(card, "div");
    add(body, "strong", blog.title);
    const count = posts.filter((post) => makerOf(post) === blog.maker).length;
    if (count) add(body, "small", `${count} ${t("games")}`);
    outLink(body, t("blogSee"), blog.site);
  }
  action(cards, t("blogEmpty"), connectBlog).className = "slot";
  action(cards, t("blogAdd"), connectBlog).className = "join";
  $("blogCards").replaceChildren(cards);
};

addEventListener("DOMContentLoaded", () => {
  const press = (box, button) => {
    for (const other of box.children) other.setAttribute("aria-pressed", String(other === button));
  };
  for (const button of $("bestTabs").children) {
    button.addEventListener("click", () => {
      bestRange = button.dataset.range;
      press($("bestTabs"), button);
      renderBest();
    });
  }
  for (const button of $("boardTabs").children) {
    button.addEventListener("click", () => {
      boardCategory = button.dataset.category;
      press($("boardTabs"), button);
      renderThreads();
    });
  }
  $("savedTab").addEventListener("click", () => {
    filter.value = "fav";
    limit = PAGE;
    update();
  });
  for (const button of $("addTabs").children) button.addEventListener("click", () => showForm(button.dataset.form));
  for (const link of document.querySelectorAll('a[href="#submit"]')) link.addEventListener("click", () => showForm("form"));
  const openConnect = () => {
    if (location.hash === "#connect") connectBlog();
  };
  addEventListener("hashchange", openConnect);
  openConnect();
  $("quickLink").addEventListener("paste", () => setTimeout(() => $("autofill").click()));
  $("form").addEventListener("invalid", (event) => {
    for (let box = event.target.closest("details"); box; box = box.parentElement.closest("details")) box.open = true;
  }, true);
  $("form").elements.name.addEventListener("change", checkAdmin);
  checkAdmin();
  $("copyCode").addEventListener("click", () => {
    const key = readKey(read("board-nick", ""));
    if (key) copyText(key);
    else toast(t("noCode"));
  });
  $("codeForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { name, code } = event.target.elements;
    const note = $("codeResult");
    try {
      const me = await whoami(code.value.trim());
      if (me?.name !== name.value.trim()) {
        note.textContent = t("codeBad");
        return;
      }
      saveKey(me.name, code.value.trim());
      write("board-nick", me.name);
      $("form").elements.name.value = me.name;
      code.value = "";
      note.textContent = t("codeOk");
      checkAdmin();
      render();
    } catch {
      note.textContent = t("network");
    }
  });
  const board = $("boardForm");
  board.elements.name.value = read("board-nick", "");
  const loadThreads = async () => {
    try {
      threads = await fetchList("board");
      renderThreads();
    } catch {
      $("threads").textContent = t("loadFail");
    }
  };
  board.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(board));
    const nickname = fields.name.trim();
    const note = $("boardResult");
    const button = board.querySelector("button");
    button.disabled = true;
    note.textContent = t("posting");
    try {
      const sent = await send("board", { ...fields, name: nickname }, readKey(nickname));
      note.textContent = sent.ok ? t("sent") : explain(sent.status, "board", sent.data.error);
      if (sent.ok) {
        write("board-nick", nickname);
        board.elements.title.value = "";
        board.elements.body.value = "";
        await loadThreads();
      }
    } catch {
      note.textContent = t("network");
    }
    button.disabled = false;
  });
  loadThreads();
  fetchList("notices").then((data) => {
    notices = data;
    renderNews();
  }).catch(() => {});
});
