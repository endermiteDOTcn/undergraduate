#include <stddef.h>
#define STB_IMAGE_IMPLEMENTATION
#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image.h"
#include "stb_image_write.h"

#if defined(_WIN32) || defined(_WIN64)
#define EXPORT __declspec(dllexport)
#else
#define EXPORT
#endif

unsigned char *img_data = NULL;
int img_width, img_height, img_channels;

EXPORT int load_test_image()
{
    if (img_data)
        stbi_image_free(img_data);
    img_data = stbi_load("teacher.png", &img_width, &img_height, &img_channels, 3);
    return img_data != NULL ? 1 : 0;
}

EXPORT int get_width() { return img_width; }
EXPORT int get_height() { return img_height; }

EXPORT int get_red_val(int x, int y)
{
    if (!img_data || x < 0 || x >= img_width || y < 0 || y >= img_height)
        return 0;
    int index = (y * img_width + x) * 3;
    return img_data[index + 0];
}

EXPORT void set_red_val(int x, int y, int value)
{
    if (!img_data || x < 0 || x >= img_width || y < 0 || y >= img_height)
        return;
    int index = (y * img_width + x) * 3;
    img_data[index + 0] = value;
}

EXPORT void save_image()
{
    if (!img_data)
        return;
    stbi_write_png("teacher.png", img_width, img_height, img_channels, img_data, img_width * img_channels);
}

EXPORT void free_image()
{
    if (img_data)
    {
        stbi_image_free(img_data);
        img_data = NULL;
    }
}