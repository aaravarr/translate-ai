package dto

import (
	"encoding/json"
	"fmt"
	"github.com/hertz-contrib/sse"
	"log"
)

type Response struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Body    any    `json:"body"`
}

func Success(body any) *Response {
	return &Response{
		Code:    0,
		Message: "success",
		Body:    body,
	}
}

func Error(err error, message string) *Response {
	return &Response{
		Code:    -1,
		Message: fmt.Sprintf("%s: %s", message, err.Error()),
	}
}

func Errorf(format string, a ...any) *Response {
	return &Response{
		Code:    -1,
		Message: fmt.Sprintf(format, a...),
	}
}

func SendEvent(s *sse.Stream, event string, data string) {
	if event == "error" {
		log.Printf("[EVENT_ERROR] %s", data)
	}

	err := s.Publish(&sse.Event{
		Event: event,
		Data:  []byte(data),
	})

	if err != nil {
		log.Printf("[ERROR] send event error: %s; event: %s, data: %s", err.Error(), event, data)
	}
}

func SendEventJSON(s *sse.Stream, event string, data interface{}) {
	dataBytes, err := json.Marshal(data)
	if err != nil {
		log.Printf("[ERROR] json marshal event data error: %s; event: %s, data: %#v", err.Error(), event, data)

		return
	}

	SendEvent(s, event, string(dataBytes))
}
