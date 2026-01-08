<script lang="ts">
  import Card from '$/components/Card/Card.svelte';
  import { Button } from '$/components/ui/button';
  import { stateStore, updateCode } from '$/util/state';
  import SparklesIcon from '~icons/material-symbols/auto-awesome-rounded';
  import AutoFixIcon from '~icons/material-symbols/auto-fix-high';

  let prompt = $state('');
  let isGenerating = $state(false);
  let errorMsg = $state('');
  let resultMsg = $state('');

  // RC Copilot configuration
  const RC_COPILOT_ENDPOINT = 'http://localhost:3000';

  async function generateDiagram() {
    if (!prompt.trim()) return;

    isGenerating = true;
    errorMsg = '';
    resultMsg = '';

    try {
      // Get current diagram code from editor
      const currentCode = $stateStore.code || '';

      // Build prompt with current code and user request
      const fullPrompt = buildPromptWithCurrentCode(currentCode, prompt);

      // Submit to RC Copilot streaming chat endpoint
      const response = await fetch(`${RC_COPILOT_ENDPOINT}/api/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: fullPrompt,
          useAgentMode: false
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to submit: ${response.statusText}`);
      }

      // Handle streaming response
      const resultText = await handleStreamingResponse(response);

      // Extract Mermaid diagram from response
      const diagram = extractDiagram(resultText);

      if (diagram) {
        // Update editor with new diagram
        updateCode(diagram, { updateDiagram: true, resetPanZoom: true });
        resultMsg = 'Diagram updated successfully!';
      } else {
        errorMsg = 'No diagram found in response. Check console.';
        console.log('RC Copilot response:', resultText);
      }
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : String(error);
    } finally {
      isGenerating = false;
    }
  }

  async function handleStreamingResponse(response: Response): Promise<string> {
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body available');
    }

    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // Decode the chunk and add to buffer
        buffer += decoder.decode(value, { stream: true });

        // Process complete lines
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line in buffer

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6); // Remove 'data: ' prefix

            if (data === '[DONE]') {
              return fullText;
            }

            try {
              const json = JSON.parse(data);
              if (json.chunk) {
                fullText += json.chunk;
              }
            } catch {
              // Ignore parse errors for malformed chunks
              console.warn('Failed to parse chunk:', data);
            }
          }
        }
      }

      return fullText;
    } finally {
      reader.releaseLock();
    }
  }

  function buildPromptWithCurrentCode(currentCode: string, userRequest: string): string {
    const codeSection = currentCode
      ? `CURRENT DIAGRAM:\n\`\`\`mermaid\n${currentCode}\n\`\`\`\n\n`
      : '';

    return `You are a Mermaid diagram assistant. The user is working on a Mermaid diagram and wants to make changes.

${codeSection}USER REQUEST:
${userRequest}

INSTRUCTIONS:
- Modify the current diagram according to the user's request, or create a new one if there's no current diagram.
- Return ONLY the complete edited Mermaid diagram code.
- Use valid Mermaid syntax.
- Output format: a single fenced code block with 'mermaid' language marker.
- Do NOT include explanations, descriptions, or any text outside the code block.
- The response should contain ONLY: \`\`\`mermaid\n[diagram code]\n\`\`\``;
  }

  function extractDiagram(response: string): string | null {
    // Try to extract ```mermaid ... ``` block
    const match = response.match(/```mermaid\s*\n([\s\S]*?)\n```/);
    if (match && match[1]) {
      return match[1].trim();
    }

    // Fallback: if response looks like Mermaid code directly
    const lines = response.trim().split('\n');
    const firstLine = lines[0].toLowerCase();
    if (
      firstLine.startsWith('classDiagram') ||
      firstLine.startsWith('sequenceDiagram') ||
      firstLine.startsWith('flowchart') ||
      firstLine.startsWith('stateDiagram') ||
      firstLine.startsWith('graph ')
    ) {
      return response.trim();
    }

    return null;
  }

  function loadExample(example: string) {
    prompt = example;
  }
</script>

<Card title="AI Modeling Assistant" icon={{ component: SparklesIcon }}>
  <div class="flex flex-col gap-3 p-3">
    <p class="text-sm text-muted-foreground">
      Describe how you want to modify the current diagram, or create a new one.
    </p>

    <textarea
      bind:value={prompt}
      placeholder="e.g., 'Add a decision node after the login step' or 'Create a sequence diagram for user authentication'"
      rows={4}
      class="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
    </textarea>

    <div class="flex flex-wrap gap-2">
      <Button onclick={generateDiagram} disabled={isGenerating || !prompt.trim()} size="sm">
        {#if isGenerating}
          <AutoFixIcon class="animate-spin" />
          Processing...
        {:else}
          <SparklesIcon />
          Edit Diagram
        {/if}
      </Button>
    </div>

    <details class="text-xs">
      <summary class="cursor-pointer text-muted-foreground hover:text-foreground">
        Example prompts
      </summary>
      <div class="mt-2 flex flex-col gap-1">
        <button
          class="text-left text-muted-foreground hover:text-foreground"
          onclick={() => loadExample('Add error handling with a retry loop')}>
          • Add error handling
        </button>
        <button
          class="text-left text-muted-foreground hover:text-foreground"
          onclick={() => loadExample('Convert to a sequence diagram')}>
          • Convert diagram type
        </button>
        <button
          class="text-left text-muted-foreground hover:text-foreground"
          onclick={() => loadExample('Add styling with colors and themes')}>
          • Add styling
        </button>
        <button
          class="text-left text-muted-foreground hover:text-foreground"
          onclick={() => loadExample('Create a flowchart showing user login process')}>
          • Create new diagram
        </button>
      </div>
    </details>

    {#if resultMsg}
      <div
        class="rounded bg-green-50 p-2 text-sm text-green-700 dark:bg-green-900/20 dark:text-green-400">
        ✓ {resultMsg}
      </div>
    {/if}

    {#if errorMsg}
      <div class="rounded bg-destructive/10 p-2 text-sm text-destructive">
        ⚠ {errorMsg}
      </div>
    {/if}

    <p class="text-xs text-muted-foreground">
      Requires
      <a
        href="https://github.com/marketplace/github-copilot"
        target="_blank"
        class="underline hover:text-foreground">
        RC Copilot
      </a>
      running on localhost:3000
    </p>
  </div>
</Card>
