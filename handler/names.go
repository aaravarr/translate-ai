package handler

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"

	"github.com/aaravarr/translate-ai/dto"
	"github.com/aaravarr/translate-ai/pkg/picker"
	"github.com/aaravarr/translate-ai/pkg/update"
	"github.com/cloudwego/hertz/pkg/app"
)

type nameMappingItem struct {
	OriginalName string `json:"original_name"`
	NewName      string `json:"new_name"`
}

// ParseNames 解析上传的 xlsx 名称映射表，返回 [{original_name, new_name}]
func ParseNames(ctx context.Context, c *app.RequestContext) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("请上传名称映射文件: %s", err.Error()))
		return
	}
	file, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("打开文件失败: %s", err.Error()))
		return
	}
	defer file.Close()
	data, err := io.ReadAll(file)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("读取文件失败: %s", err.Error()))
		return
	}
	rows, err := parseXLSXRows(data)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("解析 xlsx 失败: %s", err.Error()))
		return
	}
	items := extractNameMapping(rows)
	c.JSON(http.StatusOK, dto.Success(items))
}

// PickNames 在桌面应用中使用系统原生文件选择器（Finder / 资源管理器）选择 xlsx 并解析
func PickNames(ctx context.Context, c *app.RequestContext) {
	if !update.DesktopMode {
		c.JSON(http.StatusBadRequest, dto.Errorf("仅桌面应用支持原生文件选择"))
		return
	}
	filePath, canceled, err := picker.PickFile(ctx, "Select an .xlsx name mapping file")
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("打开文件选择器失败: %s", err.Error()))
		return
	}
	if canceled {
		c.JSON(http.StatusOK, map[string]any{
			"code":    0,
			"message": "cancelled",
			"body":    nil,
		})
		return
	}
	data, err := os.ReadFile(filePath)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("读取文件失败: %s", err.Error()))
		return
	}
	rows, err := parseXLSXRows(data)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("解析 xlsx 失败: %s", err.Error()))
		return
	}
	c.JSON(http.StatusOK, dto.Success(extractNameMapping(rows)))
}

type xlsxSharedStrings struct {
	SI []struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	} `xml:"si"`
}

type xlsxCell struct {
	Ref  string `xml:"r,attr"`
	Type string `xml:"t,attr"`
	V    string `xml:"v"`
	IS   struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	} `xml:"is"`
}

type xlsxRow struct {
	Cells []xlsxCell `xml:"c"`
}

type xlsxWorksheet struct {
	SheetData struct {
		Rows []xlsxRow `xml:"row"`
	} `xml:"sheetData"`
}

func colIndexFromRef(ref string) int {
	col := 0
	for _, r := range ref {
		if r >= 'A' && r <= 'Z' {
			col = col*26 + int(r-'A'+1)
		} else if r >= 'a' && r <= 'z' {
			col = col*26 + int(r-'a'+1)
		} else {
			break
		}
	}
	return col - 1
}

func parseXLSXRows(data []byte) ([][]string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, fmt.Errorf("不是有效的 xlsx 文件")
	}

	readZipFile := func(name string) ([]byte, error) {
		for _, f := range zr.File {
			if f.Name == name {
				rc, err := f.Open()
				if err != nil {
					return nil, err
				}
				defer rc.Close()
				return io.ReadAll(rc)
			}
		}
		return nil, nil
	}

	var shared []string
	if sstData, err := readZipFile("xl/sharedStrings.xml"); err != nil {
		return nil, err
	} else if len(sstData) > 0 {
		var sst xlsxSharedStrings
		if err := xml.Unmarshal(sstData, &sst); err != nil {
			return nil, err
		}
		for _, si := range sst.SI {
			if si.T != "" {
				shared = append(shared, si.T)
			} else {
				var sb strings.Builder
				for _, r := range si.R {
					sb.WriteString(r.T)
				}
				shared = append(shared, sb.String())
			}
		}
	}

	var sheetData []byte
	if d, err := readZipFile("xl/worksheets/sheet1.xml"); err != nil {
		return nil, err
	} else if len(d) > 0 {
		sheetData = d
	} else {
		for _, f := range zr.File {
			if strings.HasPrefix(f.Name, "xl/worksheets/sheet") && strings.HasSuffix(f.Name, ".xml") {
				rc, err := f.Open()
				if err != nil {
					return nil, err
				}
				sheetData, err = io.ReadAll(rc)
				rc.Close()
				if err != nil {
					return nil, err
				}
				break
			}
		}
	}
	if len(sheetData) == 0 {
		return nil, fmt.Errorf("没有找到工作表")
	}

	var ws xlsxWorksheet
	if err := xml.Unmarshal(sheetData, &ws); err != nil {
		return nil, err
	}

	var rows [][]string
	for _, row := range ws.SheetData.Rows {
		maxCol := 0
		values := make(map[int]string)
		for i, cell := range row.Cells {
			idx := colIndexFromRef(cell.Ref)
			if cell.Ref == "" {
				idx = i
			}
			if idx < 0 {
				idx = i
			}
			value := cell.V
			switch cell.Type {
			case "s":
				if n, err := strconv.Atoi(strings.TrimSpace(cell.V)); err == nil && n >= 0 && n < len(shared) {
					value = shared[n]
				}
			case "inlineStr":
				if cell.IS.T != "" {
					value = cell.IS.T
				} else {
					var sb strings.Builder
					for _, r := range cell.IS.R {
						sb.WriteString(r.T)
					}
					value = sb.String()
				}
			}
			values[idx] = strings.TrimSpace(value)
			if idx+1 > maxCol {
				maxCol = idx + 1
			}
		}
		out := make([]string, maxCol)
		for i := 0; i < maxCol; i++ {
			out[i] = values[i]
		}
		rows = append(rows, out)
	}
	return rows, nil
}

func extractNameMapping(rows [][]string) []nameMappingItem {
	originalCol, newCol := 0, 1
	startRow := 0

	if len(rows) > 0 {
		for i := 0; i < len(rows); i++ {
			if len(rows[i]) >= 2 && (strings.TrimSpace(rows[i][0]) != "" || strings.TrimSpace(rows[i][1]) != "") {
				r := rows[i]
				oc, nc := -1, -1
				for col, raw := range r {
					h := strings.ToLower(strings.TrimSpace(raw))
					h = strings.NewReplacer(" ", "", "_", "", "-", "").Replace(h)
					switch h {
					case "originalname", "original", "source", "原名", "原名称", "人名":
						if oc == -1 {
							oc = col
						}
					case "newname", "new", "translation", "translated", "replace", "译名", "新名称", "新名", "翻译", "替换为":
						if nc == -1 {
							nc = col
						}
					}
				}
				if oc >= 0 && nc >= 0 {
					originalCol, newCol = oc, nc
					startRow = i + 1
				} else if isHeaderRow(r) {
					startRow = i + 1
				}
				break
			}
		}
	}

	items := make([]nameMappingItem, 0)
	for i := startRow; i < len(rows); i++ {
		r := rows[i]
		if len(r) == 0 {
			continue
		}
		get := func(col int) string {
			if col >= 0 && col < len(r) {
				return strings.TrimSpace(r[col])
			}
			return ""
		}
		orig := get(originalCol)
		newName := get(newCol)
		if orig == "" && newName == "" {
			continue
		}
		items = append(items, nameMappingItem{OriginalName: orig, NewName: newName})
	}
	return items
}

func isHeaderRow(r []string) bool {
	if len(r) < 2 {
		return false
	}
	norm := func(v string) string {
		v = strings.ToLower(strings.TrimSpace(v))
		return strings.NewReplacer(" ", "", "_", "", "-", "").Replace(v)
	}
	c0 := norm(r[0])
	c1 := norm(r[1])
	switch c0 {
	case "originalname", "original", "source", "原名", "原名称", "人名":
		return true
	}
	switch c1 {
	case "newname", "new", "translation", "translated", "replace", "译名", "新名称", "翻译", "替换为":
		return true
	}
	return false
}
