from ddgs import DDGS

results = DDGS().text("python programming", max_results=5)
for result in results:
    print(result)

print("\n")
results = DDGS().images(
    keywords="butterfly",
    region="wt-wt",
    safesearch="off",
    size=None,
    color="Monochrome",
    type_image=None,
    layout=None,
    license_image=None,
    max_results=100,
)
for image in results:
    print(image)
# [
#     {
#         "title": "File:The Sun by the Atmospheric Imaging Assembly of NASA's Solar ...",
#         "image": "https://upload.wikimedia.org/wikipedia/commons/b/b4/The_Sun_by_the_Atmospheric_Imaging_Assembly_of_NASA's_Solar_Dynamics_Observatory_-_20100819.jpg",
#         "thumbnail": "https://tse4.mm.bing.net/th?id=OIP.lNgpqGl16U0ft3rS8TdFcgEsEe&pid=Api",
#         "url": "https://en.wikipedia.org/wiki/File:The_Sun_by_the_Atmospheric_Imaging_Assembly_of_NASA's_Solar_Dynamics_Observatory_-_20100819.jpg",
#         "height": 3860,
#         "width": 4044,
#         "source": "Bing",
#     }, ...
# ]