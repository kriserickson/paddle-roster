const TWO_DECIMAL_PLACES = 2;
const WAIT_BEFORE_PRINT = 250;
const COMPACT_FONT_LIMIT = 0.038;
const STANDARD_FONT_LIMIT = 0.032;
const RESTING_NAMES_PER_ROW = 2;

import { defineStore } from 'pinia';
import latinFont from '~/assets/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2?inline';
import extendedLatinFont from '~/assets/fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2?inline';
import { UserPreferencesApiSupabase } from '~/services/userPreferencesApiSupabase';
import type { Game, GameSchedule, PrintOptions } from '~/types';

function escapeText(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export const usePrintStore = defineStore('print', () => {
  /**
   * Default print options
   */
  const defaultPrintOptions: PrintOptions = {
    colorMode: true,
    compactLayout: false,
    eventDate: '',
    eventSubtitle: '',
    eventTitle: '',
    location: '',
    organizer: '',
    orientation: 'landscape',
    showRatings: true
  };

  /**
   * State
   */
  const printOptions = ref<PrintOptions>(Object.assign({}, defaultPrintOptions));
  const isLoadingPreferences = ref(false);

  /**
   * API
   */
  const preferencesApi = new UserPreferencesApiSupabase();

  /**
   * Actions
   */
  function generatePrintHTML(
    schedule: GameSchedule,
    options: PrintOptions,
    playerStore?: ReturnType<typeof usePlayerStore>
  ): string {
    // Use the passed playerStore or try to get it (for backwards compatibility)
    const store = playerStore || (typeof usePlayerStore === 'function' ? usePlayerStore() : null);

    if (!store) {
      throw new Error('Player store not available for generating print HTML');
    }

    function playerName(id: string): string {
      return store?.getPlayer(id)?.name || 'Unknown Player';
    }

    // Build a disambiguation map so players sharing the same first name get enough
    // of their last name appended to tell them apart (e.g. "John Do" vs "John Da").
    // Only computed when compact mode is active.
    const compactNameMap: Map<string, string> = (() => {
      if (!(options.compactLayout ?? false)) {
        return new Map();
      }

      // Collect every player ID that appears in the schedule
      const playerIds = new Set<string>();
      for (const round of schedule.rounds) {
        for (const game of round) {
          for (const id of game.team1) {
            playerIds.add(id);
          }
          for (const id of game.team2) {
            playerIds.add(id);
          }
        }
      }
      for (const restRound of schedule.restingPlayers) {
        for (const id of restRound) {
          playerIds.add(id);
        }
      }

      // Split each player's name into first / last parts
      const idToNameParts = new Map<string, { first: string; last: string }>();
      for (const id of playerIds) {
        const parts = playerName(id).trim().split(/\s+/);
        idToNameParts.set(id, { first: parts[0] || '', last: parts.slice(1).join(' ') });
      }

      // Group player IDs by first name
      const byFirst = new Map<string, string[]>();
      for (const [id, { first }] of idToNameParts) {
        const group = byFirst.get(first) ?? [];
        group.push(id);
        byFirst.set(first, group);
      }

      // Resolve each group
      const nameMap = new Map<string, string>();
      for (const [firstName, ids] of byFirst) {
        nextIteration0: {
          if (ids.length === 1) {
            nameMap.set(ids[0] ?? '', firstName);
            break nextIteration0;
          }
          // Find the minimum last-name prefix length that makes all names unique
          const maxLastLen = Math.max(...ids.map(id => idToNameParts.get(id)?.last.length || 0));
          let prefixLen = 0;
          let resolved = false;
          while (!resolved) {
            prefixLen += 1;
            const seen = new Set(
              ids.map(id => {
                const last = idToNameParts.get(id)?.last;
                return last ? `${firstName} ${last.slice(0, prefixLen)}` : firstName;
              })
            );
            resolved = seen.size === ids.length;
            if (prefixLen >= maxLastLen) {
              break;
            }
          }
          for (const id of ids) {
            const last = idToNameParts.get(id)?.last;
            nameMap.set(id, last ? `${firstName} ${last.slice(0, prefixLen)}` : firstName);
          }
        }
      }

      return nameMap;
    })();

    function getDisplayName(id: string, compactMode: boolean): string {
      if (!compactMode) {
        return playerName(id);
      }
      if (compactNameMap.has(id)) {
        return compactNameMap.get(id) ?? playerName(id);
      }
      // Fallback: first name only
      const nameParts = playerName(id).trim().split(/\s+/);
      return nameParts[0] || playerName(id);
    }

    function formatSkillLevel(level: number): string {
      return level % 1 === 0 ? level.toString() : level.toFixed(TWO_DECIMAL_PLACES);
    }

    function getPlayerSkill(id: string): number {
      return store?.getPlayer(id)?.skillLevel || 0;
    }

    const colorStyles = options.colorMode
      ? `
        /* team1 row: warm peach; team2 row: white */
        .team1 {
            background-color: #fce5cd;
        }

        .team2 {
            background-color: #ffffff;
        }

        /* Round header alternates opposite to resting:
           odd rounds = peach (matches game cells), even rounds = white */
        tbody tr:nth-child(odd) td.round-header {
            background-color: #fce5cd;
        }

        tbody tr:nth-child(even) td.round-header {
            background-color: #ffffff;
        }

        /* Resting: whole td coloured (different colour from game cells), content transparent */
        tbody tr:nth-child(odd) td.resting-cell {
            background-color: #ffffff;
        }

        tbody tr:nth-child(even) td.resting-cell {
            background-color: #cce4f7;
        }

        .resting-players {
            background: transparent;
        }

    `
      : `
        /* team1 row: grey; team2 row: white */
        .team1 {
            background: #b0b0b0;
        }

        .team2 {
            background: #ffffff;
        }

        /* Round header alternates opposite to resting */
        tbody tr:nth-child(odd) td.round-header {
            background: #b0b0b0;
        }

        tbody tr:nth-child(even) td.round-header {
            background: #ffffff;
        }

        /* Resting: whole td coloured, content transparent */
        tbody tr:nth-child(odd) td.resting-cell {
            background: #ffffff;
        }

        tbody tr:nth-child(even) td.resting-cell {
            background: #b0b0b0;
        }

        .resting-players {
            background: transparent;
        }

    `;

    const landscape = options.orientation === 'landscape';
    const title = escapeText(options.eventTitle || 'Pickleball Schedule');
    let html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <style>
        /* Embed the font so the sandboxed preview, downloaded HTML and PDF work offline. */
        @font-face {
            font-family: 'Atkinson Hyperlegible Next';
            font-weight: 200 800;
            src: url("${latinFont}") format('woff2');
        }

        @font-face {
            font-family: 'Atkinson Hyperlegible Next';
            font-weight: 200 800;
            src: url("${extendedLatinFont}") format('woff2');
            unicode-range: U+0100-02BA, U+1E00-1EFF, U+2C60-2C7F, U+A720-A7FF;
        }

        @page {
            size: letter ${landscape ? 'landscape' : 'portrait'};
            margin: 0.35in;
        }

        html {
            color-scheme: light;
            background: white;
        }

        body {
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            margin: 0;
            font: bold 18px/1.08 'Atkinson Hyperlegible Next', Arial, sans-serif;
            color: #111;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
        }

        @media screen {
            body:not(.printing) {
                height: 100vh;
                padding: min(3.2vmax, 5vmin);
            }
        }

        body.printing {
            width: ${landscape ? '10.3in' : '7.8in'};
            /* Leave room for fractional border and page rounding in the print engine. */
            height: calc(${landscape ? '7.8in' : '10.3in'} - 2px);
        }

        .header {
            display: flex;
            flex-wrap: wrap;
            align-items: baseline;
            justify-content: center;
            gap: 0.1em 0.8em;
            text-align: center;
            overflow-wrap: anywhere;
            margin-bottom: 0.2em;
        }

        .header h1 {
            margin: 0;
            font-size: 1.2em;
        }

        .event-info {
            font-size: 0.8em;
            font-weight: normal;
        }

        .schedule-grid {
            width: 100%;
            height: 100%;
            flex: 1;
            font: inherit;
            border-collapse: collapse;
        }

        .schedule-grid th,
        .schedule-grid td {
            border: 1px solid #333;
            text-align: center;
            vertical-align: middle;
            padding: 0;
        }

        .schedule-grid th,
        .round-header {
            font-size: 0.85em;
            padding: 0.14em;
            white-space: nowrap;
        }

        .round-header {
            font-size: 1em;
        }

        .game-holder {
            height: 100%;
            display: flex;
            flex-direction: column;
        }

        .team {
            flex: 1;
            align-content: center;
            padding: 0.06em 0.16em;
        }

        .player {
            display: inline-block;
            white-space: nowrap;
        }

        .separator {
            font-size: 0.78em;
            font-weight: normal;
        }

        .rating {
            font-size: 0.7em;
            font-weight: normal;
        }

        .stacked-ratings .team {
            white-space: nowrap;
            line-height: 1;
        }

        .stacked-ratings .player,
        .stacked-ratings .separator {
            vertical-align: top;
        }

        .stacked-ratings .rating {
            display: block;
            font-size: 0.6em;
            color: #333;
        }

        .team2 {
            border-top: 1px solid #555;
        }

        .resting-players {
            padding: 0.12em 0.2em;
        }

        .resting-pairs {
            display: grid;
            grid-template-columns: auto auto;
            column-gap: 0.45em;
        }

        ${colorStyles}
    </style>
</head>
<body>
    `;

    // Header
    html += '<div class="header">';
    html += `<h1>${title}</h1>`;

    const eventParts = [];
    if (options.eventDate) {
      eventParts.push(`Date: ${escapeText(options.eventDate)}`);
    }
    if (options.location) {
      eventParts.push(`Location: ${escapeText(options.location)}`);
    }
    if (options.organizer) {
      eventParts.push(`Organizer: ${escapeText(options.organizer)}`);
    }
    if (eventParts.length) {
      html += `<div class="event-info">${eventParts.join(' • ')}</div>`;
    }
    html += '</div>';

    // Generate schedule grid
    html += '<table class="schedule-grid">';

    // Check if there are any resting players in the entire schedule
    const hasRestingPlayers = schedule.restingPlayers.some(round => round.length > 0);

    // Header row
    html += '<thead><tr><th>Round</th>';
    for (let court = 1; court <= schedule.options.numberOfCourts; court += 1) {
      html += `<th>Court ${court}</th>`;
    }
    if (hasRestingPlayers) {
      html += '<th>Resting</th>';
    }
    html += '</tr></thead><tbody>';

    // Data rows
    for (let roundIndex = 0; roundIndex < schedule.rounds.length; roundIndex += 1) {
      const round = schedule.rounds[roundIndex];
      const restingPlayers = schedule.restingPlayers[roundIndex];

      html += `<tr><td class="round-header">${roundIndex + 1}</td>`;

      // Games for each court
      for (let court = 1; court <= schedule.options.numberOfCourts; court += 1) {
        const game = round?.find(g => g.court === court);

        html += '<td class="game-cell">';
        if (game) {
          html += generateGameHTML(game, playerName, formatSkillLevel, getPlayerSkill, options, getDisplayName);
        }
        html += '</td>';
      }

      // Resting players
      if (hasRestingPlayers) {
        html += '<td class="game-cell resting-cell">';
        if (restingPlayers && restingPlayers.length > 0) {
          const restingNames = restingPlayers.map(
            id => `<span class="player">${escapeText(getDisplayName(id, options.compactLayout ?? false))}</span>`
          );
          const pairNames = options.compactLayout && restingPlayers.length > RESTING_NAMES_PER_ROW;
          html += pairNames
            ? `<div class="resting-players resting-pairs">${restingNames.join('')}</div>`
            : `<div class="resting-players">${restingNames.join('<br>')}</div>`;
        } else {
          html += '-';
        }
        html += '</td>';
      }

      html += '</tr>';
    }

    // Measure the actual text in the printable document, including any wrapped teams.
    // The same layout runs in the preview, print window, downloaded HTML and PDF iframe.
    html += `
    </tbody></table>
    <script>
        function largestFont(grid, width, bottom) {
            let low = 1;
            let high = Math.max(width, bottom) * ${options.compactLayout ? COMPACT_FONT_LIMIT : STANDARD_FONT_LIMIT};
            while (high - low > 0.25) {
                const size = (low + high) / 2;
                document.body.style.fontSize = size + 'px';
                const table = grid.getBoundingClientRect();
                if (table.width <= width && table.bottom <= bottom) {
                    low = size;
                } else {
                    high = size;
                }
            }
            return low;
        }

        function fitSchedule() {
            const body = document.body;
            const grid = document.querySelector('.schedule-grid');
            const padding = parseFloat(getComputedStyle(body).paddingLeft);
            const bounds = body.getBoundingClientRect();
            const width = Math.ceil(bounds.width - 2 * padding);
            const bottom = bounds.bottom - padding;

            // Measure the natural height before distributing spare space between rounds.
            grid.style.flex = 'none';
            grid.style.height = 'auto';
            grid.classList.remove('stacked-ratings');
            let size = largestFont(grid, width, bottom);
            // Keep teammates on one line when moving ratings below their names allows larger type.
            if (grid.querySelector('.separator') && grid.querySelector('.rating')) {
                grid.classList.add('stacked-ratings');
                const stacked = largestFont(grid, width, bottom);
                if (stacked >= size) {
                    size = stacked;
                } else {
                    grid.classList.remove('stacked-ratings');
                }
            }
            body.style.fontSize = size + 'px';
            grid.style.height = '100%';
            grid.style.flex = '1';
        }

        fitSchedule();
        document.fonts.ready.then(fitSchedule);
        window.addEventListener('resize', fitSchedule);
        window.addEventListener('beforeprint', () => {
            document.body.classList.add('printing');
            fitSchedule();
        });
        window.addEventListener('afterprint', () => {
            document.body.classList.remove('printing');
            fitSchedule();
        });
    </script>
    </body></html>`;

    return html;
  }

  function generateGameHTML(
    game: Game,
    playerName: (id: string) => string,
    formatSkillLevel: (level: number) => string,
    getPlayerSkill: (id: string) => number,
    options: PrintOptions,
    getDisplayName?: (id: string, compactMode: boolean) => string
  ): string {
    function player(id: string): string {
      const name = escapeText(getDisplayName?.(id, options.compactLayout ?? false) ?? playerName(id));
      const rating = options.showRatings
        ? ` <span class="rating">(${formatSkillLevel(getPlayerSkill(id))})</span>`
        : '';
      return `<span class="player">${name}${rating}</span>`;
    }

    const separator = options.compactLayout ? ' <span class="separator">&amp;</span>&nbsp;' : '<br>';
    return `<div class="game-holder">
      <div class="team team1">${game.team1.map(player).join(separator)}</div>
      <div class="team team2">${game.team2.map(player).join(separator)}</div>
    </div>`;
  }

  function printSchedule(
    schedule: GameSchedule,
    customOptions?: Partial<PrintOptions>,
    playerStore?: ReturnType<typeof usePlayerStore>
  ): void {
    const options = Object.assign({}, printOptions.value, customOptions);
    const html = generatePrintHTML(schedule, options, playerStore);

    // Create a new window for printing
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();

      // Wait for content to load, then print
      printWindow.onload = () => {
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, WAIT_BEFORE_PRINT);
      };
    } else {
      // Fallback: create a blob and open it
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `pickleball-schedule-${new Date().toISOString().split('T')[0]}.html`;
      link.click();
      URL.revokeObjectURL(url);
    }
  }

  function downloadScheduleHTML(
    schedule: GameSchedule,
    customOptions?: Partial<PrintOptions>,
    playerStore?: ReturnType<typeof usePlayerStore>
  ): void {
    const options = Object.assign({}, printOptions.value, customOptions);
    const html = generatePrintHTML(schedule, options, playerStore);

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pickleball-schedule-${new Date().toISOString().split('T')[0]}.html`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function updatePrintOptions(newOptions: Partial<PrintOptions>): void {
    printOptions.value = Object.assign({}, printOptions.value, newOptions);
  }

  function resetPrintOptions(): void {
    printOptions.value = Object.assign({}, defaultPrintOptions);
  }

  /**
   * Load user's saved print preferences from Supabase
   */
  async function loadUserPrintPreferences(): Promise<void> {
    try {
      isLoadingPreferences.value = true;
      const userPrefs = await preferencesApi.getUserPreferences();
      // Only the current roster keeps its name while reusable print settings are loaded.
      printOptions.value = Object.assign({}, userPrefs.printOptions, { eventTitle: printOptions.value.eventTitle });
    } catch (error) {
      console.error('Error loading user print preferences:', error);

      // Fall back to default options if loading fails
      printOptions.value = Object.assign({}, defaultPrintOptions, { eventTitle: printOptions.value.eventTitle });
    } finally {
      isLoadingPreferences.value = false;
    }
  }

  /**
   * Save user's print preferences to Supabase
   */
  async function saveUserPrintPreferences(): Promise<void> {
    try {
      const userPrefs = await preferencesApi.getUserPreferences();
      const updatedPrefs = Object.assign({}, userPrefs, {
        printOptions: Object.assign({}, printOptions.value)
      });
      await preferencesApi.saveUserPreferences(updatedPrefs);
    } catch (error) {
      console.error('Error saving user print preferences:', error);
      throw error;
    }
  }

  return {
    defaultPrintOptions,
    downloadScheduleHTML,
    generatePrintHTML,
    isLoadingPreferences,
    loadUserPrintPreferences,
    // State
    printOptions: readonly(printOptions),
    // Actions
    printSchedule,
    resetPrintOptions,
    saveUserPrintPreferences,
    updatePrintOptions
  };
});
