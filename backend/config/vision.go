package config

import (
	"context"
	"log"

	vision "cloud.google.com/go/vision/v2/apiv1"
)

// Google Cloud Vision API 요청에 사용할 객체
var VisionClient *vision.ImageAnnotatorClient

func ConnectVision() error {

	// 클라이언트 생성에 사용할 기본 Context
	ctx := context.Background()

	// Google Cloud Vision 클라이언트 생성 및 초기화
	client, err := vision.NewImageAnnotatorClient(ctx)

	// 초기화 실패 시 오류 반환
	if err != nil {
		return err
	}

	// 다른 패키지에서도 사용할 수 있도록 저장
	VisionClient = client

	log.Println("Google Cloud Vision 클라이언트 초기화 성공 !")

	return nil
}
