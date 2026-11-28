/*
 * Fallbacks for newer glibc functions. glibc_floor.py binds most calls
 * unversioned so a host libc that has the function wins. It redirects termios
 * calls by name because glibc 2.42 changed their return values.
 * Build without fortify or stack protector to stay within the old baseline.
 */
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>
#include <termios.h>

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

static speed_t legacy_baud_rate(tcflag_t code) {
  static const speed_t standard[] = {
      0, 50, 75, 110, 134, 150, 200, 300,
      600, 1200, 1800, 2400, 4800, 9600, 19200, 38400,
  };
  static const speed_t extended[] = {
      0, 57600, 115200, 230400, 460800, 500000, 576000, 921600,
      1000000, 1152000, 1500000, 2000000, 2500000, 3000000, 3500000, 4000000,
  };
  /* Linux x86-64 encodes rates in four bits and uses bit 12 for the
   * extended table. Its first entry is BOTHER. Older glibc tcgetattr
   * only provides the encoded rate, so BOTHER has no numeric value here. */
  return code & 0010000u ? extended[code & 017u] : standard[code & 017u];
}

speed_t macro_cfgetospeed(const struct termios *tty) {
  speed_t (*get_speed)(const struct termios *) =
      dlvsym(RTLD_DEFAULT, "cfgetospeed", "GLIBC_2.42");
  if (get_speed)
    return get_speed(tty);
  return legacy_baud_rate(tty->c_cflag & CBAUD);
}

speed_t macro_cfgetispeed(const struct termios *tty) {
  speed_t (*get_speed)(const struct termios *) =
      dlvsym(RTLD_DEFAULT, "cfgetispeed", "GLIBC_2.42");
  if (get_speed)
    return get_speed(tty);
  /* A zero input code means the terminal uses the output rate. */
  tcflag_t input_code = (tty->c_cflag & CIBAUD) >> 16;
  if (input_code == 0)
    input_code = tty->c_cflag & CBAUD;
  return legacy_baud_rate(input_code);
}
