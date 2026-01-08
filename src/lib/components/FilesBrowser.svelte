<script lang="ts">
  import Card from '$/components/Card/Card.svelte';
  import { Button } from '$/components/ui/button';
  import { selectedPath } from '$/stores/fileSelection';
  import { updateCode } from '$/util/state';
  import { browser } from '$app/environment';
  import DescriptionIcon from '~icons/material-symbols/description-rounded';
  import FolderOpenIcon from '~icons/material-symbols/folder-open-rounded';

  interface FileEntry {
    name: string;
    handle?: FileSystemFileHandle;
    file?: File;
  }

  let entries: FileEntry[] = $state([]);
  let errorMsg = $state('');

  const isTextLike = (name: string) => {
    const lc = name.toLowerCase();
    return (
      lc.endsWith('.mmd') ||
      lc.endsWith('.mermaid') ||
      lc.endsWith('.md') ||
      lc.endsWith('.txt') ||
      lc.endsWith('.mer') ||
      lc.endsWith('.merm')
    );
  };

  async function pickDirectory() {
    errorMsg = '';
    entries = [];
    try {
      if (!browser) return;
      // Prefer File System Access API when available
      if ('showDirectoryPicker' in window) {
        // @ts-expect-error showDirectoryPicker may not be present in lib.dom typings yet
        const dirHandle: FileSystemDirectoryHandle = await (
          window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }
        ).showDirectoryPicker();
        // Iterate directory entries using the directory handle iterator
        // Some environments have different iterator typings; coerce to a known async iterable
        type DirEntry = [string, FileSystemHandle];
        const entriesIter =
          (dirHandle as unknown as { entries?: () => AsyncIterable<DirEntry> }).entries?.() ??
          (async function* (): AsyncIterable<DirEntry> {
            yield* [] as DirEntry[];
          })();
        for await (const [name, handle] of entriesIter) {
          const kind = (handle as unknown as { kind?: string }).kind;
          if (kind === 'file' && isTextLike(name)) {
            entries = [...entries, { name, handle: handle as FileSystemFileHandle }];
          }
        }
        entries.sort((a, b) => a.name.localeCompare(b.name));
      } else {
        // Fallback to input with webkitdirectory
        document.getElementById('folderInput')?.dispatchEvent(new MouseEvent('click'));
      }
    } catch (err) {
      errorMsg = String(err);
    }
  }

  async function loadFile(entry: FileEntry) {
    try {
      let text = '';
      if (entry.handle) {
        const file = await entry.handle.getFile();
        text = await file.text();
      } else if (entry.file) {
        text = await entry.file.text();
      }
      if (text) {
        updateCode(text, { updateDiagram: true, resetPanZoom: true });
        // Update shared selectedPath store so other components (AI assistant) know
        // which file was selected. Use the entry.name which preserves relative path.
        selectedPath.set(entry.name);
      }
    } catch (e) {
      errorMsg = String(e);
    }
  }

  interface FileWithPath extends File {
    webkitRelativePath?: string;
  }

  function onFolderInputChange(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    entries = files
      .filter((f) => isTextLike(f.name))
      // Show relative paths if available to preserve folder structure
      .map((file) => ({ name: (file as FileWithPath).webkitRelativePath || file.name, file }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
</script>

<Card title="Files" icon={{ component: FolderOpenIcon }}>
  <div class="flex flex-col gap-2 p-2">
    <div class="flex items-center gap-2">
      <Button onclick={pickDirectory} size="sm">
        <FolderOpenIcon />
        Open folder…
      </Button>
      <input
        id="folderInput"
        type="file"
        multiple
        webkitdirectory
        onchange={onFolderInputChange}
        class="hidden" />
    </div>

    {#if entries.length === 0}
      <p class="text-sm text-muted-foreground">Pick a folder to browse Mermaid files.</p>
    {/if}

    <div class="max-h-56 overflow-auto rounded border">
      {#each entries as entry (entry.name)}
        <button
          class="flex w-full items-center gap-2 border-b px-3 py-2 text-left last:border-b-0 hover:bg-muted/60"
          title={entry.name}
          onclick={() => loadFile(entry)}>
          <DescriptionIcon class="shrink-0" />
          <span class="truncate">{entry.name}</span>
        </button>
      {/each}
    </div>

    {#if errorMsg}
      <div
        class="rounded border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
        {errorMsg}
      </div>
    {/if}
  </div>
</Card>
