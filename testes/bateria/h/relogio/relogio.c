// @arquivo  relogio.c: relógio de teste (biblioteca em C): a bateria roda sempre no mesmo dia e hora.
// @tipo     teste
// @usa      gcc
// @usado-por montar-ambiente.sh, religar.sh
// relogio.c: relógio de teste. Troca a hora de parede (CLOCK_REALTIME) só para os processos que carregam esta biblioteca
// (LD_PRELOAD): banco local, "Supabase" de teste, app, serviços falsos, roteiros e o navegador que eles abrem.
// Serve para a bateria rodar sempre no mesmo dia e hora (ela foi escrita numa quinta à noite) e para "viajar no tempo" num teste.
// O arquivo indicado por RELOGIO_ARQ diz a hora, e pode mudar com tudo ligado (é relido no máximo 4 vezes por segundo):
//   "-27000" ou "+3600"  = hora real somada a esse número de segundos (o relógio anda normalmente);
//   "=1796337000"        = hora parada nesse instante (segundos desde 1970). Usada entre um roteiro e outro.
// Os relógios de intervalo (CLOCK_MONOTONIC) ficam como são: esperas e temporizadores não mudam.
// Compilar: gcc -O2 -fPIC -shared -o relogio.so relogio.c -ldl
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>
#include <sys/syscall.h>
#include <sys/time.h>

static int (*real_cg)(clockid_t, struct timespec *);
static char arq_buf[1024];   // cópia própria do caminho: o navegador reescreve a área de ambiente dos processos filhos
static const char *arq;
static volatile long valor;          // deslocamento (segundos) ou o instante parado
static volatile int parado;
static volatile long proxima_leitura_ms = -1;
static volatile int pronto;

static int cg(clockid_t id, struct timespec *ts) {
  if (real_cg) return real_cg(id, ts);
  return (int)syscall(SYS_clock_gettime, id, ts);
}

__attribute__((constructor)) static void iniciar(void) {
  real_cg = (int (*)(clockid_t, struct timespec *))dlsym(RTLD_NEXT, "clock_gettime");
  const char *e = getenv("RELOGIO_ARQ");
  if (e && *e) { size_t i = 0; for (; e[i] && i < sizeof arq_buf - 1; i++) arq_buf[i] = e[i]; arq_buf[i] = 0; arq = arq_buf; }
  pronto = 1;
}

static void ler_arquivo(void) {
  char b[40]; long v = 0; int neg = 0, fixo = 0, i = 0, digitos = 0;
  int fd = open(arq, O_RDONLY | O_CLOEXEC);
  if (fd < 0) return;
  ssize_t n = read(fd, b, sizeof b - 1); close(fd);
  if (n <= 0) return;
  b[n] = 0;
  if (b[0] == '=') { fixo = 1; i = 1; } else if (b[0] == '-') { neg = 1; i = 1; } else if (b[0] == '+') i = 1;
  for (; i < n && b[i] >= '0' && b[i] <= '9'; i++) { v = v * 10 + (b[i] - '0'); digitos++; }
  if (!digitos) return;                       // arquivo pela metade (está sendo escrito): fica com o valor anterior
  valor = neg ? -v : v; parado = fixo;
}

static void atualizar(void) {
  struct timespec m;
  if (cg(CLOCK_MONOTONIC_COARSE, &m) != 0) return;
  long agora_ms = m.tv_sec * 1000L + m.tv_nsec / 1000000L;
  if (agora_ms >= proxima_leitura_ms) { proxima_leitura_ms = agora_ms + 250; ler_arquivo(); }
}

int clock_gettime(clockid_t id, struct timespec *ts) {
  int r = cg(id, ts);
  if (r == 0 && ts && pronto && arq && (id == CLOCK_REALTIME || id == CLOCK_REALTIME_COARSE)) {
    atualizar();
    if (parado) { ts->tv_sec = valor; ts->tv_nsec = 0; } else ts->tv_sec += valor;
  }
  return r;
}

int gettimeofday(struct timeval *restrict tv, void *restrict tz) {
  (void)tz;
  struct timespec ts;
  if (!tv) return 0;
  if (clock_gettime(CLOCK_REALTIME, &ts) != 0) return -1;
  tv->tv_sec = ts.tv_sec; tv->tv_usec = ts.tv_nsec / 1000;
  return 0;
}

time_t time(time_t *t) {
  struct timespec ts;
  if (clock_gettime(CLOCK_REALTIME, &ts) != 0) return (time_t)-1;
  if (t) *t = ts.tv_sec;
  return ts.tv_sec;
}

int timespec_get(struct timespec *ts, int base) {
  if (base != TIME_UTC || !ts) return 0;
  return clock_gettime(CLOCK_REALTIME, ts) == 0 ? base : 0;
}
