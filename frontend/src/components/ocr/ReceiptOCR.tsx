import api from '../../api/axios'

export const runOCR = async (file: File): Promise<string> => {
    const formData = new FormData()

    formData.append('image', file)

    const response = await api.post('/api/ocr', formData)

    return response.data.text
}