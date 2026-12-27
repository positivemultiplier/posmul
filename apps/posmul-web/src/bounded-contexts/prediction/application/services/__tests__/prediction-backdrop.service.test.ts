import {
  buildEditorialBackdropPrompt,
  extractImageFromInteractionResponse,
} from "../prediction-backdrop.service";

describe("prediction-backdrop.service pure helpers", () => {
  it("buildEditorialBackdropPrompt는 3D가 아닌 현실 에디토리얼 사진 프롬프트를 생성한다", () => {
    const prompt = buildEditorialBackdropPrompt({
      title: "[실적공시] 삼성전자 이번 분기 연결 영업이익 10조 원 돌파할까?",
      description: "반도체 업황 회복과 HBM 출하량 증가가 실적 핵심 변수입니다.",
      category: "ECONOMY",
      subcategory: "earnings",
    });

    expect(prompt).toContain("삼성전자 이번 분기 연결 영업이익 10조 원 돌파할까?");
    expect(prompt).toContain("Realistic cinematic editorial photography");
    expect(prompt).toContain("NO 3D plastic CGI");
    expect(prompt).toContain("ABSOLUTELY NO TEXT");
  });

  it("extractImageFromInteractionResponse는 steps 배열에서 마지막 image 블록을 추출한다", () => {
    const sampleBase64 = "A".repeat(64);
    const extracted = extractImageFromInteractionResponse({
      steps: [
        { type: "user_input", content: [{ type: "text", text: "prompt" }] },
        {
          type: "model_output",
          content: [
            { type: "text", text: "done" },
            { type: "image", mime_type: "image/jpeg", data: sampleBase64 },
          ],
        },
      ],
    });

    expect(extracted).toEqual({
      dataBase64: sampleBase64,
      mimeType: "image/jpeg",
    });
    expect(extractImageFromInteractionResponse({ steps: [] })).toBeNull();
  });
});
