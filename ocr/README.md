# 글자 인식 모델

사진과 스캔한 PDF의 글자를 브라우저 안에서 읽는 데 씁니다. 사진은 서버로 나가지 않습니다.

| 파일 | 역할 | 원본 |
|---|---|---|
| `find.onnx` | 글자가 있는 줄 찾기 | [PP-OCRv5_mobile_det](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx) |
| `read.onnx` | 한글·영어 읽기 | [korean_PP-OCRv5_mobile_rec](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx) |
| `chars.json` | 읽을 수 있는 글자 목록 | 위 모델의 `inference.yml` |

- 만든 곳: PaddlePaddle (PaddleOCR), 라이선스: [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- 바꾼 점: 내려받는 용량을 줄이려고 가중치를 32비트에서 16비트로 저장했습니다.
- `worker.js`는 GStudy에서 직접 작성했습니다. 실행에는 [ONNX Runtime Web](https://github.com/microsoft/onnxruntime)(MIT)을 씁니다.
