// T0 speed on a phone: load time, whole-file real-time factor, and the cost
// of one live-following hop (decode the last WINDOW seconds, every HOP).
//
//   bench <model> <tokens> <threads> <wav>...
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "c-api.h"

static double now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec + t.tv_nsec / 1e9;
}

static int cmp(const void *a, const void *b) {
  double x = *(const double *)a, y = *(const double *)b;
  return x < y ? -1 : x > y;
}

static double decode(const SherpaOnnxOfflineRecognizer *r, const float *s, int n, int print) {
  double t0 = now();
  const SherpaOnnxOfflineStream *st = SherpaOnnxCreateOfflineStream(r);
  SherpaOnnxAcceptWaveformOffline(st, 16000, s, n);
  SherpaOnnxDecodeOfflineStream(r, st);
  const SherpaOnnxOfflineRecognizerResult *res = SherpaOnnxGetOfflineStreamResult(st);
  if (print) printf("    %s\n", res->text);
  SherpaOnnxDestroyOfflineRecognizerResult(res);
  SherpaOnnxDestroyOfflineStream(st);
  return now() - t0;
}

int main(int argc, char **argv) {
  if (argc < 5) {
    fprintf(stderr, "usage: bench model tokens threads wav...\n");
    return 1;
  }
  SherpaOnnxOfflineRecognizerConfig c;
  memset(&c, 0, sizeof(c));
  c.feat_config.sample_rate = 16000;
  c.feat_config.feature_dim = 80;
  c.model_config.zipformer_ctc.model = argv[1];
  c.model_config.tokens = argv[2];
  c.model_config.num_threads = atoi(argv[3]);
  c.model_config.provider = "cpu";
  c.decoding_method = "greedy_search";

  double t0 = now();
  const SherpaOnnxOfflineRecognizer *r = SherpaOnnxCreateOfflineRecognizer(&c);
  if (!r) {
    fprintf(stderr, "could not load the model\n");
    return 1;
  }
  printf("load %.3f s, threads %s\n", now() - t0, argv[3]);

  const double HOP = 0.4, WINDOW = 5.0;
  double audio = 0, whole = 0;
  double hops[20000];
  int nh = 0;
  for (int i = 4; i < argc; i++) {
    const SherpaOnnxWave *w = SherpaOnnxReadWave(argv[i]);
    if (!w) continue;
    audio += w->num_samples / 16000.0;
    whole += decode(r, w->samples, w->num_samples, i == 4);
    for (double t = HOP; t <= w->num_samples / 16000.0 && nh < 20000; t += HOP) {
      double a = t - WINDOW > 0 ? t - WINDOW : 0;
      int s0 = (int)(a * 16000), s1 = (int)(t * 16000);
      hops[nh++] = decode(r, w->samples + s0, s1 - s0, 0);
    }
    SherpaOnnxFreeWave(w);
  }
  qsort(hops, nh, sizeof(double), cmp);
  double sum = 0;
  for (int i = 0; i < nh; i++) sum += hops[i];
  printf("audio %.1f s, whole-file RTF %.4f\n", audio, whole / audio);
  printf("hop (last %.0f s every %.1f s): n %d, mean %.3f s, p50 %.3f, p90 %.3f, max %.3f; busy %.0f%% of the time\n",
         WINDOW, HOP, nh, sum / nh, hops[nh / 2], hops[nh * 9 / 10], hops[nh - 1], 100 * (sum / nh) / HOP);
  SherpaOnnxDestroyOfflineRecognizer(r);
  return 0;
}
