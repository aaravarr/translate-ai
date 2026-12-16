package document

import (
	"bytes"
	"fmt"
	"github.com/aaravarr/translate-ai/pkg/parser"
	"io"
	"strings"

	"github.com/carmel/gooxml/document"
)

func ReadText(text string) ([]parser.Chapter, error) {
	return parser.SplitChapters(strings.Split(text, "\n")), nil
}

func ReadTxt(reader io.Reader) ([]parser.Chapter, error) {
	content, err := io.ReadAll(reader)
	if err != nil {
		return nil, err
	}

	lines := strings.Split(string(content), "\n")

	return parser.SplitChapters(lines), nil
}

func ReadDocx(reader io.Reader) ([]parser.Chapter, error) {
	content, err := io.ReadAll(reader)
	if err != nil {
		return nil, err
	}

	bytesReader := bytes.NewReader(content)
	doc, err := document.Read(bytesReader, bytesReader.Size())
	if err != nil {
		return nil, err
	}

	var lines []string
	for _, para := range doc.Paragraphs() {
		text := ""
		for _, run := range para.Runs() {
			text += run.Text()
		}
		if text != "" {
			lines = append(lines, strings.TrimSpace(text))
		}
	}

	return parser.SplitChapters(lines), nil
}

func SaveDocx(chapters []parser.Chapter) (*bytes.Buffer, error) {
	doc := document.New()

	for i, chap := range chapters {
		if i > 0 {
			doc.AddParagraph()
		}

		// 添加章节标题
		if i > 0 && chap.Number > 0 {
			titleRun := doc.AddParagraph().AddRun()
			if chap.Title != "" {
				titleRun.AddText(fmt.Sprintf("Chapter %d %s", chap.Number, chap.Title))
			} else {
				titleRun.AddText(fmt.Sprintf("Chapter %d", chap.Number))
			}
		}

		doc.AddParagraph()

		// 添加章节内容
		for _, line := range strings.Split(chap.Text, "\n\n") {
			if line != "" {
				para := doc.AddParagraph()
				run := para.AddRun()
				run.AddText(line)
			}
		}
	}

	buf := new(bytes.Buffer)
	err := doc.Save(buf)
	if err != nil {
		return nil, err
	}

	return buf, nil
}
