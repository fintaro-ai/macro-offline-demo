/*
 * Fallbacks for functions that only glibc >= 2.42 provides. The bundled
 * libraries call them, and glibc_floor.py binds those calls unversioned, so a
 * host libc that has the function wins and this file only fills the gap on
 * older hosts. Build without fortify or stack protector: this library must not
 * require any glibc symbol version itself beyond the old baseline.
 */
#include <arpa/inet.h>
#include <stdlib.h>
#include <string.h>

void free_sized(void *ptr, size_t size) {
  (void)size;
  free(ptr);
}

void free_aligned_sized(void *ptr, size_t alignment, size_t size) {
  (void)alignment;
  (void)size;
  free(ptr);
}

void *__memset_explicit_chk(void *s, int c, size_t n, size_t destlen) {
  volatile unsigned char *p = s;
  if (n > destlen)
    abort();
  while (n--)
    *p++ = (unsigned char)c;
  return s;
}

int __inet_pton_chk(int af, const char *src, void *dst, size_t dstlen) {
  if ((af == AF_INET && dstlen < 4) || (af == AF_INET6 && dstlen < 16))
    abort();
  return inet_pton(af, src, dst);
}
