// b <model> <feats.f32> <frames> <threads> <out.f32>: the model once per window, timed; the last answer written out
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include "onnxruntime_c_api.h"
static const OrtApi *g;
#define CK(x) do { OrtStatus *st_ = (x); if (st_) { fprintf(stderr, "%s\n", g->GetErrorMessage(st_)); exit(1); } } while (0)
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static int cmp(const void *a, const void *b) { double x = *(double *)a, y = *(double *)b; return x < y ? -1 : x > y; }
int main(int c, char **v) {
  g = OrtGetApiBase()->GetApi(ORT_API_VERSION);
  int T = atoi(v[3]); float *f = malloc(T * 80 * 4); FILE *h = fopen(v[2], "rb"); fread(f, 4, T * 80, h); fclose(h);
  OrtEnv *e; CK(g->CreateEnv(ORT_LOGGING_LEVEL_ERROR, "b", &e));
  OrtSessionOptions *o; CK(g->CreateSessionOptions(&o)); CK(g->SetIntraOpNumThreads(o, atoi(v[4]))); CK(g->AddSessionConfigEntry(o, "session.intra_op.allow_spinning", "0"));
  double t0 = now(); OrtSession *s; CK(g->CreateSession(e, v[1], o, &s)); printf("load %.0f ms\n", now() - t0);
  OrtAllocator *a; CK(g->GetAllocatorWithDefaultOptions(&a));
  size_t ni, no; CK(g->SessionGetInputCount(s, &ni)); CK(g->SessionGetOutputCount(s, &no));
  const char *in[4], *out[4]; for (size_t i = 0; i < ni; i++) CK(g->SessionGetInputName(s, i, a, (char **)&in[i])); for (size_t i = 0; i < no; i++) CK(g->SessionGetOutputName(s, i, a, (char **)&out[i]));
  OrtMemoryInfo *m; CK(g->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &m));
  int64_t sh[] = {1, T, 80}, l[] = {T}, ls[] = {1}; OrtValue *iv[2] = {0};
  CK(g->CreateTensorWithDataAsOrtValue(m, f, T * 80 * 4, sh, 3, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &iv[0]));
  CK(g->CreateTensorWithDataAsOrtValue(m, l, 8, ls, 1, ONNX_TENSOR_ELEMENT_DATA_TYPE_INT64, &iv[1]));
  double t[60]; OrtValue *ov[4];
  for (int k = 0; k < 60; k++) { for (size_t i = 0; i < no; i++) ov[i] = 0; t0 = now(); CK(g->Run(s, 0, in, (const OrtValue *const *)iv, ni, out, no, ov)); t[k] = now() - t0; if (k < 59) for (size_t i = 0; i < no; i++) g->ReleaseValue(ov[i]); }
  qsort(t, 60, 8, cmp); printf("run p50 %.1f ms, p90 %.1f ms\n", t[30], t[54]);
  OrtTensorTypeAndShapeInfo *si; CK(g->GetTensorTypeAndShape(ov[0], &si)); size_t n; CK(g->GetTensorShapeElementCount(si, &n)); float *d; CK(g->GetTensorMutableData(ov[0], (void **)&d));
  h = fopen(v[5], "wb"); fwrite(d, 4, n, h); fclose(h); printf("%zu numbers\n", n);
}
