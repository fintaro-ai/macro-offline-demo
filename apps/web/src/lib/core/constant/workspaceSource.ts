/** Public release exports use v<build version>, including its commit suffix. */
export const SOURCE_REPOSITORY_URL = 'https://github.com/fintaro-ai/workspace';
export const BUILD_SOURCE_URL = `${SOURCE_REPOSITORY_URL}/tree/${encodeURIComponent(`v${import.meta.env.__APP_VERSION__}`)}`;
