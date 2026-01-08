<script lang="ts">
  import Card from '$/components/Card/Card.svelte';
  import { Button } from '$/components/ui/button';
  import { stateStore } from '$/util/state';
  import SparklesIcon from '~icons/material-symbols/auto-awesome-rounded';
  import CodeIcon from '~icons/material-symbols/code-rounded';

  let isGenerating = $state(false);
  let errorMsg = $state('');
  let resultMsg = $state('');
  let progress = $state('');

  // RC Copilot configuration
  const RC_COPILOT_ENDPOINT = 'http://localhost:3000';

  async function generateCode() {
    isGenerating = true;
    errorMsg = '';
    resultMsg = '';
    progress = 'Analyzing diagram and workspace...';

    try {
      // Get current diagram code
      const currentDiagram = $stateStore.code || '';

      if (!currentDiagram.trim()) {
        errorMsg = 'No diagram available. Please create a diagram first.';
        return;
      }

      // Check if /src directory exists with code
      const hasSrcCode = await checkForExistingCode();

      // Build prompt based on whether code exists
      const fullPrompt = buildCodeGenerationPrompt(currentDiagram, hasSrcCode);

      progress = 'Sending request to RC Copilot...';

      // Submit to RC Copilot smart chat endpoint
      const response = await fetch(`${RC_COPILOT_ENDPOINT}/api/chat/smart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: fullPrompt,
          useAgentMode: true
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to submit: ${response.statusText}`);
      }

      progress = 'Receiving response...';

      // Handle streaming response
      const resultText = await handleStreamingResponse(response);

      if (resultText) {
        resultMsg = hasSrcCode
          ? 'Code updated successfully! Check the /src directory for changes.'
          : 'Code generated successfully! Check the /src directory for new files and test cases.';
        progress = '';
      } else {
        errorMsg = 'No response received. Check console for details.';
        console.log('RC Copilot response:', resultText);
      }
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : String(error);
      progress = '';
    } finally {
      isGenerating = false;
    }
  }

  async function checkForExistingCode(): Promise<boolean> {
    // Simple heuristic: check if the workspace has a /src directory with code files
    // In a real implementation, this would use file system APIs or a backend call
    // For now, we'll assume it's available through the workspace structure
    // This is a placeholder - you may need to implement actual file checking logic
    return false; // Default to assuming no code exists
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
                // Update progress with latest chunk
                progress = 'Processing: ' + fullText.slice(-50) + '...';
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

  function buildCodeGenerationPrompt(diagram: string, hasExistingCode: boolean): string {
    if (hasExistingCode) {
      return `You are a code generation assistant. The user has an existing codebase under /src and wants to update it according to their Mermaid diagram design.

CURRENT MERMAID DIAGRAM:
\`\`\`mermaid
${diagram}
\`\`\`

TASK:
Analyze the existing code in the /src directory and update it to match the design specified in the Mermaid diagram above.

INSTRUCTIONS:
1. Read and understand the current code structure in /src
2. Identify the components, classes, functions, and modules shown in the diagram
3. Update the existing code to align with the diagram architecture
4. Ensure all relationships and dependencies shown in the diagram are reflected in the code
5. Add or update test cases as needed
6. Preserve existing functionality unless it conflicts with the diagram
7. Follow best practices and coding conventions used in the existing codebase
8. Create or update documentation to reflect the changes

Please proceed with updating the code.`;
    } else {
      return `You are a code generation assistant. The user wants to generate a complete codebase with test cases based on their Mermaid diagram design.

MERMAID DIAGRAM:
\`\`\`mermaid
${diagram}
\`\`\`

TASK:
Generate a complete, production-ready PoC (Frontend-Only) codebase under the /src directory based on the design specified in the Mermaid diagram above.

INSTRUCTIONS:
1. Analyze the diagram to understand the architecture, components, and relationships
2. Determine the appropriate programming language and framework based on the diagram type and context
3. Generate all necessary source files including:
   - Main application code
   - Classes, interfaces, and modules as shown in the diagram
   - Configuration files
   - Dependencies management files (package.json, requirements.txt, etc.)
4. Create comprehensive test cases for all components:
   - Unit tests for individual functions/methods
   - Integration tests for component interactions
   - End-to-end tests if applicable
5. Follow best practices:
   - Clean code principles
   - Proper error handling
   - Documentation and comments
   - Type safety where applicable
6. Ensure all relationships and flows shown in the diagram are implemented correctly
7. Ensure there is an index.html or equivalent entry point for the application.
8. Make a nice but not to sophisitcated design, that is use some basic CSS framework like TailwindCSS or Bootstrap.
9. Include a README.md with setup instructions and architecture overview

Please proceed with generating the complete codebase and test cases.`;
    }
  }
</script>

<Card title="Code Generation" icon={{ component: CodeIcon }}>
  <div class="flex flex-col gap-3 p-3">
    <p class="text-sm text-muted-foreground">
      Generate or update code based on your Mermaid diagram design. The assistant will analyze your
      diagram and create a complete codebase with test cases.
    </p>

    <div
      class="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm dark:border-blue-800 dark:bg-blue-900/20">
      <p class="font-semibold text-blue-900 dark:text-blue-300">How it works:</p>
      <ul class="mt-2 space-y-1 text-blue-800 dark:text-blue-400">
        <li>• <strong>No code in /src:</strong> Generates complete codebase with tests</li>
        <li>• <strong>Code exists in /src:</strong> Updates existing code to match diagram</li>
        <li>• Uses diagram structure to determine architecture and relationships</li>
      </ul>
    </div>

    <div class="flex flex-wrap gap-2">
      <Button
        onclick={generateCode}
        disabled={isGenerating || !$stateStore.code?.trim()}
        class="flex-grow">
        {#if isGenerating}
          <CodeIcon class="animate-pulse" />
          Generating Code...
        {:else}
          <SparklesIcon />
          Generate Code
        {/if}
      </Button>
    </div>

    {#if progress}
      <div
        class="rounded bg-blue-50 p-2 text-sm text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
        ⏳ {progress}
      </div>
    {/if}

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
      running on localhost:3000 with agent mode enabled
    </p>
  </div>
</Card>
