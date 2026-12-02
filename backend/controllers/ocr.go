package controllers

import (
	"context"
	"io"
	"log"
	"momo/config"
	"net/http"
	"time"

	visionpb "cloud.google.com/go/vision/v2/apiv1/visionpb"
	"github.com/gin-gonic/gin"
)

func AnalyzeReceipt(c *gin.Context) {
	// Google Vision 클라이언트 초기화 여부 확인
	if config.VisionClient == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error": "OCR service unavailable",
		})
		return
	}

	// 파일 및 HTTP 요청 크기 제한
	const maxFileSize = 5 * 1024 * 1024

	c.Request.Body = http.MaxBytesReader(
		c.Writer,
		c.Request.Body,
		maxFileSize+1024*1024,
	)

	// 이미지 파일 수신
	file, err := c.FormFile("image")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Image file is required or invalid",
		})
		return
	}

	// 이미지 파일 크기 검증
	if file.Size > maxFileSize {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{
			"error": "Image file is too large",
		})
		return
	}

	// 이미지 파일 열기
	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to open image file",
		})
		return
	}

	defer src.Close()

	// 이미지 바이너리 데이터 읽기
	imageData, err := io.ReadAll(src)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to read image file",
		})
		return
	}

	// 이미지 파일 형식 검증
	contentType := http.DetectContentType(imageData)

	if contentType != "image/jpeg" &&
		contentType != "image/png" &&
		contentType != "image/webp" {
		c.JSON(http.StatusUnsupportedMediaType, gin.H{
			"error": "Unsupported image format",
		})
		return
	}

	// OCR 요청 제한 시간 설정
	ctx, cancel := context.WithTimeout(
		c.Request.Context(),
		15*time.Second,
	)

	defer cancel()

	// 무엇을 분석할 것인가?
	image := &visionpb.Image{
		Content: imageData,
	}

	// 어떤 기능으로 분석할 것인가?
	feature := &visionpb.Feature{
		Type: visionpb.Feature_DOCUMENT_TEXT_DETECTION,
	}

	// 위 두 가지를 하나의 구조체로 합체
	imageRequest := &visionpb.AnnotateImageRequest{
		Image:    image,
		Features: []*visionpb.Feature{feature},
	}

	// 최종 Google Vision API 요청 객체 생성
	request := &visionpb.BatchAnnotateImagesRequest{
		Requests: []*visionpb.AnnotateImageRequest{imageRequest},
	}

	// Google Cloud Vision OCR 요청
	response, err := config.VisionClient.BatchAnnotateImages(ctx, request)

	if err != nil {
		log.Println("Google Vision OCR 실패:", err)

		c.JSON(http.StatusBadGateway, gin.H{
			"error": "Failed to analyze receipt",
		})
		return
	}

	// 이미지 분석 응답 존재 여부 확인
	if len(response.GetResponses()) == 0 {
		c.JSON(http.StatusBadGateway, gin.H{
			"error": "No OCR response received",
		})
		return
	}

	// 첫 번째 이미지 분석 결과 가져오기
	result := response.GetResponses()[0]

	// 이미지 분석 오류 확인
	if result.GetError().GetCode() != 0 {
		log.Println("이미지 분석 실패:", result.GetError().GetCode())

		c.JSON(http.StatusBadGateway, gin.H{
			"error": "Failed to analyze image",
		})
		return
	}

	// 인식된 전체 텍스트 가져오기
	annotation := result.GetFullTextAnnotation()

	// 인식된 텍스트가 없는 경우
	if annotation == nil || annotation.GetText() == "" {
		c.JSON(http.StatusUnprocessableEntity, gin.H{
			"error": "No text detected",
		})
		return
	}

	// OCR 분석 결과 반환
	c.JSON(http.StatusOK, gin.H{
		"text": annotation.GetText(),
	})
}
