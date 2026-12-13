# /// script
# dependencies = ["trimesh", "numpy", "lxml", "networkx", "scipy", "lib3mf"]
# ///
"""Load the A/B downloads using a mesh reader independent of the app."""
from pathlib import Path
from zipfile import ZipFile
import trimesh
import lib3mf
import numpy as np

dest = Path(__file__).parent.parent / "test-results"
with ZipFile(dest / "A-B-obj.zip") as obj:
    for name in ("ambigram.obj", "colors.mtl"):
        obj.extract(name, dest)
reference = None
for name in ("A-B.stl", "A-B.3mf", "ambigram.obj"):
    mesh = trimesh.load(dest / name, force="mesh")
    # OBJ material boundaries can introduce extra vertex records.
    mesh.merge_vertices(merge_tex=True, merge_norm=True)
    stats = [*mesh.extents, mesh.volume, len(mesh.faces)]
    print(name, mesh.is_volume, mesh.is_watertight, mesh.is_winding_consistent, stats)
    assert mesh.is_volume and mesh.is_watertight and mesh.is_winding_consistent
    if reference is None:
        reference = stats
    np.testing.assert_allclose(stats, reference, rtol=1e-6)

wrapper = lib3mf.get_wrapper()
model = wrapper.CreateModel()
reader = model.QueryReader("3mf")
reader.SetStrictModeActive(True)
reader.ReadFromFile(str(dest / "A-B.3mf"))
assert reader.GetWarningCount() == 0
items = model.GetMeshObjects()
assert items.MoveNext()
obj = items.GetCurrentMeshObject()
assert obj.IsManifoldAndOriented() and obj.IsValid()
assert obj.GetTriangleCount() == reference[-1]
materials = {obj.GetTriangleProperties(i).PropertyIDs[0] for i in range(obj.GetTriangleCount())}
group = model.GetBaseMaterialGroupByID(obj.GetTriangleProperties(0).ResourceID)
assert {group.GetName(i) for i in materials} == {"Front", "Side", "Base"}
assert {bytes(group.GetDisplayColor(i)).hex() for i in materials} == {
    "ff582bff", "3459eaff", "f5f3edff"
}
print("Strict 3MF import passed with 3 surface materials.")
