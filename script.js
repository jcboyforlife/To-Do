/* ======== Utilities ======== */
    const qs = (s, el=document) => el.querySelector(s);
    const qsa = (s, el=document) => Array.from(el.querySelectorAll(s));

    const STORAGE_KEY = 'todo.tasks.v1';
    const app = qs('#app');
    const listSection = qs('#listSection');
    const newTaskInput = qs('#newTaskInput');
    const addBtn = qs('#addBtn');
    const searchInput = qs('#searchInput');
    const filters = qsa('.filters button');
    const emptyState = qs('#emptyState');
    const countEl = qs('#count');
    const clearCompletedBtn = qs('#clearCompleted');
    const exportBtn = qs('#exportBtn');
    const importBtn = qs('#importBtn');
    const sortBtn = qs('#sortBtn');

/* ======== State ======== */
    let tasks = []; // { id, text, completed, createdAt }
    let currentFilter = 'all';
    let sortNewest = true;
    let dragSrcId = null;

/* ======== Persistence ======== */
    function load(){
try{
        const raw = localStorage.getItem(STORAGE_KEY);
        if(raw){
        tasks = JSON.parse(raw);
        } else {
        tasks = [];
        }
    } 
catch(e){
        console.error('Failed to load tasks', e);
        tasks = [];
    }
}

    function save(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

/* ======== Rendering ======== */
function render(){
// filter + search + sort
      const q = searchInput.value.trim().toLowerCase();
      let visible = tasks.filter(t => {
        if(currentFilter === 'active' && t.completed) return false;
        if(currentFilter === 'completed' && !t.completed) return false;
        if(q && !t.text.toLowerCase().includes(q)) return false;
        return true;
});

      visible.sort((a,b) => sortNewest ? b.createdAt - a.createdAt : a.createdAt - b.createdAt);

// clear list
      listSection.innerHTML = '';

if(visible.length === 0){
        emptyState.hidden = false;
} else {
        emptyState.hidden = true;
}

visible.forEach(t => {
        const el = document.createElement('div');
        el.className = 'task';
        el.draggable = true;
        el.dataset.id = t.id;
        el.setAttribute('role','listitem');
        el.innerHTML = `
<div class="checkbox ${t.completed ? 'checked' : ''}" role="button" aria-pressed="${t.completed}" tabindex="0" title="Toggle complete" data-action="toggle">
            ${t.completed ? '✓' : ''}
</div>
          <div class="title ${t.completed ? 'completed' : ''}" data-action="title" tabindex="0" contenteditable="false" aria-label="Task: ${escapeHtml(t.text)}">
            ${escapeHtml(t.text)}
          </div>
          <div class="meta" title="${new Date(t.createdAt).toLocaleString()}" aria-label="Created ${new Date(t.createdAt).toLocaleString()}">${timeAgo(t.createdAt)}</div>
          <button class="edit" title="Edit" data-action="edit" aria-label="Edit task">✎</button>
          <button class="delete" title="Delete" data-action="delete" aria-label="Delete task">🗑</button>
        `;

// attach events via delegation later
        listSection.appendChild(el);
});

      // update count
    const activeCount = tasks.filter(t => !t.completed).length;
    countEl.textContent = `${activeCount} item${activeCount !== 1 ? 's' : ''} left`;

    save();
    }

    /* ======== Helpers ======== */
    function timeAgo(ts){
      const s = Math.floor((Date.now() - ts) / 1000);
      if(s < 60) return `${s}s`;
      const m = Math.floor(s/60);
      if(m < 60) return `${m}m`;
      const h = Math.floor(m/60);
      if(h < 24) return `${h}h`;
      const d = Math.floor(h/24);
      return `${d}d`;
    }

    function makeId(){
      return 't_' + Math.random().toString(36).slice(2,9);
    }

    function escapeHtml(str){
      return String(str)
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;')
        .replace(/'/g,'&#039;');
    }

    /* ======== Actions ======== */
    function addTask(text){
      const trimmed = text.trim();
      if(!trimmed) return;
      const task = {
        id: makeId(),
        text: trimmed,
        completed: false,
        createdAt: Date.now()
      };
      tasks.unshift(task); // newest first
      newTaskInput.value = '';
      render();
      announce(`Added task: ${task.text}`);
    }

    function toggleComplete(id){
      const t = tasks.find(x => x.id === id);
      if(!t) return;
      t.completed = !t.completed;
      render();
    }

    function deleteTask(id){
      tasks = tasks.filter(x => x.id !== id);
      render();
    }

    function startEdit(el, id){
      const titleEl = el.querySelector('[data-action="title"]');
      titleEl.contentEditable = 'true';
      titleEl.focus();
      selectAllText(titleEl);
      // store a snapshot
      el.dataset.editing = 'true';
      // listen for blur/enter/escape
      function finish(saveChange){
        if(saveChange){
          const newText = titleEl.innerText.trim();
          if(newText) {
            const t = tasks.find(x => x.id === id);
            if(t) t.text = newText;
          } else {
            // if empty after edit, delete it
            deleteTask(id);
          }
        } else {
          // revert DOM to current state from tasks
          const t = tasks.find(x => x.id === id);
          if(t) titleEl.textContent = t ? t.text : '';
        }
        titleEl.contentEditable = 'false';
        delete el.dataset.editing;
        titleEl.removeEventListener('keydown', onKey);
        titleEl.removeEventListener('blur', onBlur);
        render();
      }
      function onKey(e){
        if(e.key === 'Enter'){
          e.preventDefault();
          finish(true);
        } else if(e.key === 'Escape'){
          e.preventDefault();
          finish(false);
        }
      }
      function onBlur(){ finish(true); }
      titleEl.addEventListener('keydown', onKey);
      titleEl.addEventListener('blur', onBlur);
    }

    function selectAllText(node){
      const range = document.createRange();
      range.selectNodeContents(node);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }

    function clearCompleted(){
      tasks = tasks.filter(t => !t.completed);
      render();
      announce('Cleared completed tasks');
    }

    function exportTasks(){
      const data = JSON.stringify(tasks, null, 2);
      // download as file
      const blob = new Blob([data], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'todo-tasks.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    function importTasks(){
      const raw = prompt('Paste JSON tasks to import (this will overwrite current list):');
      if(!raw) return;
      try{
        const parsed = JSON.parse(raw);
        if(Array.isArray(parsed)){
          // basic validation
          tasks = parsed.map(p => ({
            id: p.id || makeId(),
            text: String(p.text || '').trim(),
            completed: !!p.completed,
            createdAt: p.createdAt ? Number(p.createdAt) : Date.now()
          })).filter(x => x.text);
          render();
          announce('Imported tasks');
        } else {
          alert('Invalid format: expected an array of tasks');
        }
      } catch(e){
        alert('Invalid JSON: ' + e.message);
      }
    }

    /* Drag & drop reorder (works with touchmousedown fallback) */
    function onDragStart(e){
      const id = e.target.dataset.id;
      if(!id) return;
      dragSrcId = id;
      e.dataTransfer?.setData('text/plain', id);
      e.dataTransfer?.setDragImage(e.target, 20, 20);
      e.target.classList.add('dragging');
    }
    function onDragEnd(e){
      e.target.classList.remove('dragging');
      dragSrcId = null;
    }
    function onDragOver(e){
      e.preventDefault();
      const row = findTaskRow(e.target);
      if(!row) return;
      row.classList.add('over');
      setTimeout(()=> row.classList.remove('over'), 200);
    }
    function onDrop(e){
      e.preventDefault();
      const id = e.dataTransfer?.getData('text/plain') || dragSrcId;
      if(!id) return;
      const targetEl = findTaskRow(e.target);
      if(!targetEl) return;
      const targetId = targetEl.dataset.id;
      if(targetId === id) return;
      reorder(id, targetId);
    }
    function findTaskRow(el){
      while(el && !el.dataset?.id) el = el.parentElement;
      return el;
    }
    function reorder(srcId, destId){
      const srcIndex = tasks.findIndex(t => t.id === srcId);
      const destIndex = tasks.findIndex(t => t.id === destId);
      if(srcIndex < 0 || destIndex < 0) return;
      const [item] = tasks.splice(srcIndex, 1);
      tasks.splice(destIndex, 0, item);
      render();
      announce('Reordered task');
    }

    /* Accessibility announce small messages */
    function announce(msg){
      // small visible ARIA-announcement shim
      let el = qs('#announcer');
      if(!el){
        el = document.createElement('div');
        el.id = 'announcer';
        el.setAttribute('aria-live','polite');
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        app.appendChild(el);
      }
      el.textContent = msg;
    }

    /* ======== Event wiring ======== */
    addBtn.addEventListener('click', () => addTask(newTaskInput.value));
    newTaskInput.addEventListener('keydown', (e) => {
      if(e.key === 'Enter') addTask(newTaskInput.value);
    });

    searchInput.addEventListener('input', () => render());

    filters.forEach(btn => {
      btn.addEventListener('click', () => {
        filters.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        render();
      });
    });

    clearCompletedBtn.addEventListener('click', () => {
      if(confirm('Remove all completed tasks?')) clearCompleted();
    });

    exportBtn.addEventListener('click', () => exportTasks());
    importBtn.addEventListener('click', () => importTasks());

    sortBtn.addEventListener('click', () => {
      sortNewest = !sortNewest;
      sortBtn.textContent = sortNewest ? 'Sort: newest' : 'Sort: oldest';
      render();
    });

    // delegation for task actions
    listSection.addEventListener('click', (e) => {
      const action = e.target.dataset.action;
      const row = findTaskRow(e.target);
      if(!action || !row) return;
      const id = row.dataset.id;
      if(action === 'toggle'){
        toggleComplete(id);
      } else if(action === 'delete'){
        if(confirm('Delete this task?')) deleteTask(id);
      } else if(action === 'edit' || action === 'title'){
        startEdit(row, id);
      }
    });

    // keyboard toggle for checkbox role elements
    listSection.addEventListener('keydown', (e) => {
      const el = e.target;
      if(el.dataset?.action === 'toggle' && (e.key === 'Enter' || e.key === ' ')){
        e.preventDefault();
        const id = findTaskRow(el).dataset.id;
        toggleComplete(id);
      }

      // quick edit with Enter on title (if not editing)
      if(el.dataset?.action === 'title' && e.key === 'Enter' && !el.isContentEditable){
        e.preventDefault();
        startEdit(findTaskRow(el), findTaskRow(el).dataset.id);
      }
    });

    // drag & drop listeners (delegated)
    listSection.addEventListener('dragstart', (e) => onDragStart(e));
    listSection.addEventListener('dragend', (e) => onDragEnd(e));
    listSection.addEventListener('dragover', (e) => onDragOver(e));
    listSection.addEventListener('drop', (e) => onDrop(e));

    // Touch support: simple long-press to initiate drag (mobile)
    (function addTouchDrag(){
      let touchTimer = null;
      let touchTarget = null;
      listSection.addEventListener('touchstart', (e) => {
        const row = findTaskRow(e.target);
        if(!row) return;
        touchTarget = row;
        touchTimer = setTimeout(() => {
          row.draggable = true;
          // simulate dragstart by setting dragSrcId
          dragSrcId = row.dataset.id;
          row.classList.add('dragging');
        }, 350); // long press threshold
      }, {passive:true});

      listSection.addEventListener('touchend', () => {
        clearTimeout(touchTimer);
        if(touchTarget){
          touchTarget.draggable = false;
          touchTarget.classList.remove('dragging');
          touchTarget = null;
          dragSrcId = null;
        }
      }, {passive:true});
    })();

    /* ======== Init ======== */
    load();
    render();

    // small helper: seed example if empty (comment out if undesired)
    if(tasks.length === 0){
      tasks = [
        {id:makeId(), text:'Try adding a new task', completed:false, createdAt:Date.now()-1000*60*60},
        {id:makeId(), text:'Tap the ✎ to edit, drag to reorder', completed:false, createdAt:Date.now()-1000*60*30},
        {id:makeId(), text:'Mark tasks complete to remove them later', completed:true, createdAt:Date.now()-1000*60*10}
      ];
      save();
      render();
    }

    // Function to handle user profile photo
    function handleProfilePhoto() {
        const profileInput = document.createElement('input');
        profileInput.type = 'file';
        profileInput.accept = 'image/*';
        
        profileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    const photoUrl = event.target.result;
                    // Save to localStorage
                    localStorage.setItem('userProfilePhoto', photoUrl);
                    // Update UI if you have a profile image element
                    const profileImg = document.querySelector('.profile-photo');
                    if (profileImg) {
                        profileImg.src = photoUrl;
                    }
                };
                reader.readAsDataURL(file);
            }
        });

        profileInput.click();
    }
