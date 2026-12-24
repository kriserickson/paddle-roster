<script setup lang="ts">
import type { GameSchedule, PrintOptions } from '~/types';
import { generatePDFFromHTML } from '~/utils/pdfGenerator';

// Props
interface Props {
  open: boolean;
  schedule: GameSchedule | null;
  printOptions: PrintOptions;
}

// Emits
interface Emits {
  (e: 'update:open', value: boolean): void;
  (e: 'update:print-options', value: PrintOptions): void;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

// Stores
const printStore = usePrintStore();
const playerStore = usePlayerStore();
const toast = useToast();

// Local copy of print options that can be modified
const localPrintOptions = ref<PrintOptions>(Object.assign({}, props.printOptions));

// Update local copy when modal opens
watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      localPrintOptions.value = Object.assign({}, props.printOptions);
    }
  }
);

// Emit changes when local options change
watch(
  localPrintOptions,
  newOptions => {
    emit('update:print-options', Object.assign({}, newOptions));
  },
  { deep: true }
);

// Computed
const isOpen = computed({
  get: () => {
    return props.open;
  },
  set: (value: boolean) => {
    emit('update:open', value);
  }
});

const generatedPreviewHTML = computed(() => {
  if (!isOpen.value || !props.schedule) {
    return '';
  }
  return printStore.generatePrintHTML(props.schedule, localPrintOptions.value, playerStore);
});

async function print(): Promise<void> {
  if (!props.schedule) {
    return;
  }
  try {
    // Cast readonly types to mutable types for compatibility
    const schedule = props.schedule as GameSchedule;
    await printStore.printSchedule(schedule, localPrintOptions.value, playerStore);
  } catch (error) {
    console.error('Error printing schedule:', error);
  }
}

async function downloadPdf(): Promise<void> {
  if (!props.schedule) {
    return;
  }

  // Check if we're on the client side
  if (typeof window === 'undefined') {
    toast.add({
      color: 'error',
      description: 'PDF generation is only available in the browser.',
      title: 'PDF Generation Not Available'
    });
    return;
  }

  try {
    // Show loading toast
    toast.add({
      color: 'primary',
      description: 'Please wait while we create your PDF document.',
      title: 'Generating PDF...'
    });

    // Generate filename based on event details
    const eventTitle = localPrintOptions.value.eventTitle || 'pickleball-schedule';
    const eventDate = localPrintOptions.value.eventDate || new Date().toISOString().split('T')[0];
    const filename = `${eventTitle.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${eventDate}.pdf`;

    await generatePDFFromHTML(generatedPreviewHTML.value, {
      filename: filename,
      orientation: localPrintOptions.value.orientation
    });

    // Close loading toast and show success toast
    toast.clear();
    toast.add({
      color: 'success',
      description: `Your schedule has been downloaded as ${filename}`,
      title: 'PDF Generated Successfully'
    });
  } catch (error) {
    console.error('Error generating PDF:', error);

    // Close loading toast and show error toast
    toast.clear();
    toast.add({
      color: 'error',
      description: `There was an error creating your PDF: ${error instanceof Error ? error.message : 'Unknown error'}`,
      title: 'PDF Generation Failed'
    });
  }
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    title="Print Configuration & Preview"
    class="print-preview-modal"
    :ui="{
      wrapper: 'w-full max-w-[95vw] h-full max-h-[95vh]',
      content: 'w-full h-full max-w-none'
    }"
  >
    <template #body>
      <div class="flex flex-col-reverse md:flex-row gap-6 h-full min-h-0">
        <!-- Configuration Panel (Left Side) -->
        <div class="flex-1 min-h-0 md:flex-none md:w-80 space-y-6 overflow-y-auto pr-4 md:border-r border-gray-200">
          <!-- Header Configuration -->
          <div class="space-y-4">
            <h3 class="text-lg font-semibold text-gray-900">Event Information</h3>
            <UFormField label="Event Name" help="Cleared when you generate a new roster">
              <UInput
                v-model="localPrintOptions.eventTitle"
                placeholder="Pickleball League"
                class="form-input w-full"
              />
            </UFormField>

            <UFormField label="Event Date">
              <UInput v-model="localPrintOptions.eventDate" type="date" class="form-input w-full" />
            </UFormField>

            <UFormField label="Location">
              <UInput v-model="localPrintOptions.location" placeholder="Community Center" class="form-input w-full" />
            </UFormField>

            <UFormField label="Organizer">
              <UInput
                v-model="localPrintOptions.organizer"
                placeholder="League Coordinator"
                class="form-input w-full"
              />
            </UFormField>
          </div>

          <!-- Print Options -->
          <div class="space-y-4">
            <h3 class="text-lg font-semibold text-gray-900">Print Options</h3>

            <UFormField label="Configuration">
              <div
                id="configuration-container"
                class="space-y-4 bg-linear-to-br from-blue-50 to-blue-100 p-4 rounded-xl"
              >
                <!-- Layout and Display Options -->
                <div class="space-y-3">
                  <div class="flex items-center space-x-3">
                    <input
                      id="compact-layout-checkbox"
                      v-model="localPrintOptions.compactLayout"
                      type="checkbox"
                      class="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <label
                      for="compact-layout-checkbox"
                      class="text-sm text-blue-800 dark:text-blue-300 cursor-pointer"
                    >
                      Compact Layout
                    </label>
                  </div>
                  <div class="flex items-center space-x-3">
                    <input
                      id="color-mode-checkbox"
                      v-model="localPrintOptions.colorMode"
                      type="checkbox"
                      class="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <label for="color-mode-checkbox" class="text-sm text-blue-800 dark:text-blue-300 cursor-pointer">
                      Color Mode (uncheck for black & white printers)
                    </label>
                  </div>
                  <div class="flex items-center space-x-3">
                    <input
                      id="show-ratings-checkbox"
                      v-model="localPrintOptions.showRatings"
                      type="checkbox"
                      class="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <label for="show-ratings-checkbox" class="text-sm text-blue-800 dark:text-blue-300 cursor-pointer">
                      Show Player Skill Ratings
                    </label>
                  </div>
                </div>
              </div>
            </UFormField>
          </div>

          <!-- Action Buttons -->
          <div class="space-y-3 pt-4 border-t border-gray-200">
            <UButton class="btn-primary w-full" @click="print">
              <Icon name="mdi:printer" class="mr-2" />
              Print
            </UButton>
            <ClientOnly>
              <UButton class="btn-primary w-full" @click="downloadPdf">
                <Icon name="mdi:file-pdf-box" class="mr-2" />
                Download PDF
              </UButton>
            </ClientOnly>
            <UButton variant="ghost" class="btn-secondary w-full" @click="isOpen = false"> Cancel </UButton>
          </div>
        </div>

        <!-- Print Preview Panel (Right Side) -->
        <div class="flex-1 flex flex-col min-h-0 min-w-0">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold text-gray-900">Print Preview</h3>
            <div class="text-sm text-gray-600">
              {{ localPrintOptions.compactLayout ? 'Compact' : 'Standard' }} Layout
            </div>
          </div>
          <!-- Preview Container with Paper-like appearance -->
          <div class="preview-area flex-1 min-h-0 bg-gray-100 p-4 rounded-lg flex justify-center items-center">
            <div
              v-if="generatedPreviewHTML"
              id="print-preview-element"
              class="bg-white shadow-lg print-preview-container"
              :class="localPrintOptions.orientation"
            >
              <iframe
                class="print-preview-document"
                title="Printable schedule preview"
                :srcdoc="generatedPreviewHTML"
                sandbox="allow-scripts"
              ></iframe>
            </div>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
/* Modal isolation and dark mode styling */
.print-preview-modal :deep(.modal-header) {
  background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
  border-bottom: 2px solid var(--paddle-teal);
}

.dark .print-preview-modal :deep(.modal-header) {
  background: linear-gradient(135deg, #1e293b 0%, #334155 100%) !important;
  border-bottom: 2px solid rgba(58, 182, 187, 0.3) !important;
}

.print-preview-modal :deep(.modal-content) {
  background: white;
  border: 1px solid #e5e7eb;
}

.dark .print-preview-modal :deep(.modal-content) {
  background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%) !important;
  border: 2px solid rgba(58, 182, 187, 0.4) !important;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6) !important;
}

.print-preview-modal :deep(.modal-overlay) {
  background: rgba(0, 0, 0, 0.6);
}

.dark .print-preview-modal :deep(.modal-overlay) {
  background: rgba(15, 23, 42, 0.9) !important;
  backdrop-filter: blur(12px) !important;
}

.print-preview-modal h2 {
  font-size: 1.5rem;
}

.preview-area {
  container-type: size;
}

.print-preview-container.landscape {
  aspect-ratio: 11 / 8.5;
  width: min(100cqw, calc(100cqh * 11 / 8.5));
}

.print-preview-container.portrait {
  aspect-ratio: 8.5 / 11;
  width: min(100cqw, calc(100cqh * 8.5 / 11));
}

.print-preview-document {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
